import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { createComposition, type AppComposition } from "../../composition";
import { createHttpServer } from "./create-http-server";
import { StubLegacyAiSettingsSource } from "../../infrastructure/testing/in-memory-repositories";
import { EMPTY_RESUME_DATA } from "../../domain/resumes/user-resume.types";
import type { CVData } from "../../domain/resume/resume.types";

let composition: AppComposition;
let app: FastifyInstance;

function cookiePairFrom(res: { headers: Record<string, unknown> }): string {
    const setCookie = res.headers["set-cookie"];
    const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
    return String(raw ?? "").split(";")[0];
}

function bearer(token: string): { authorization: string } {
    return { authorization: `Bearer ${token}` };
}

async function registerUser(email: string): Promise<{ token: string; userId: string; cookie: string }> {
    const res = await app.inject({
        method: "POST",
        url: "/auth/register",
        payload: { name: "Auth Test", email, password: "supersecret123" }
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { accessToken: string; user: { id: string } };
    return { token: body.accessToken, userId: body.user.id, cookie: cookiePairFrom(res) };
}

describe("HTTP Auth + Resumes (multi-tenant)", () => {
    beforeAll(async () => {
        composition = createComposition({
            dataMode: "memory",
            secrets: { jwtSecret: "test-jwt-secret-at-least-32-chars", encryptionKeyHex: "0".repeat(64) },
            legacySettingsSource: new StubLegacyAiSettingsSource(null)
        });
        app = await createHttpServer(composition);
    });

    afterAll(async () => {
        await app.close();
        await composition.shutdown();
    });

    it("registers with httpOnly refresh cookie, rejects duplicate (409) and exposes /auth/me", async () => {
        const res = await app.inject({
            method: "POST",
            url: "/auth/register",
            payload: { name: " Maria ", email: "Maria@Test.dev", password: "supersecret123" }
        });
        expect(res.statusCode).toBe(201);
        const setCookie = String(res.headers["set-cookie"] ?? "");
        expect(setCookie).toContain("refreshToken=");
        expect(setCookie).toContain("HttpOnly");

        const body = res.json() as { accessToken: string; user: { email: string; name: string } };
        expect(body.user.email).toBe("maria@test.dev");
        expect(body.user.name).toBe("Maria");

        const duplicate = await app.inject({
            method: "POST",
            url: "/auth/register",
            payload: { name: "Outra", email: "maria@test.dev", password: "supersecret123" }
        });
        expect(duplicate.statusCode).toBe(409);

        const me = await app.inject({ method: "GET", url: "/auth/me", headers: bearer(body.accessToken) });
        expect(me.statusCode).toBe(200);
        expect(me.json().email).toBe("maria@test.dev");

        const anonymous = await app.inject({ method: "GET", url: "/auth/me" });
        expect(anonymous.statusCode).toBe(401);

        const loginBad = await app.inject({
            method: "POST",
            url: "/auth/login",
            payload: { email: "maria@test.dev", password: "erradissima1" }
        });
        expect(loginBad.statusCode).toBe(401);
    });

    it("rotates refresh token via cookie and revokes everything on reuse; logout revokes", async () => {
        const user = await registerUser("rotate@example.com");
        const login = await app.inject({
            method: "POST",
            url: "/auth/login",
            payload: { email: "rotate@example.com", password: "supersecret123" }
        });
        expect(login.statusCode).toBe(200);
        const cookie1 = cookiePairFrom(login);

        const refreshed = await app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: { cookie: cookie1 }
        });
        expect(refreshed.statusCode).toBe(200);
        const cookie2 = cookiePairFrom(refreshed);
        expect(cookie2).not.toBe(cookie1);
        expect((refreshed.json() as { accessToken: string }).accessToken).toBeTruthy();

        // Reuso do cookie antigo → 401 e revoga também a sessão nova
        const reuse = await app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: { cookie: cookie1 }
        });
        expect(reuse.statusCode).toBe(401);
        const afterReuse = await app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: { cookie: cookie2 }
        });
        expect(afterReuse.statusCode).toBe(401);

        void user;
    });

    it("logout revokes the presented refresh token", async () => {
        const user = await registerUser("logout@example.com");
        const out = await app.inject({
            method: "POST",
            url: "/auth/logout",
            headers: { ...bearer(user.token), cookie: user.cookie }
        });
        expect(out.statusCode).toBe(204);

        const refresh = await app.inject({
            method: "POST",
            url: "/auth/refresh",
            headers: { cookie: user.cookie }
        });
        expect(refresh.statusCode).toBe(401);
    });

    it("CRUD de resumes é isolado por usuário", async () => {
        const owner = await registerUser("owner@example.com");
        const other = await registerUser("other@example.com");

        const data: CVData = {
            ...structuredClone(EMPTY_RESUME_DATA),
            personal: { ...EMPTY_RESUME_DATA.personal, fullName: "Dono Um" }
        };

        const created = await app.inject({
            method: "POST",
            url: "/resumes",
            headers: bearer(owner.token),
            payload: { title: "CV do Dono", data }
        });
        expect(created.statusCode).toBe(201);
        const createdBody = created.json() as { id: string; title: string };
        expect(createdBody.title).toBe("CV do Dono");

        const listOwner = await app.inject({ method: "GET", url: "/resumes", headers: bearer(owner.token) });
        expect(listOwner.statusCode).toBe(200);
        expect((listOwner.json() as unknown[]).length).toBe(2); // default do registro + criado

        const listOther = await app.inject({ method: "GET", url: "/resumes", headers: bearer(other.token) });
        expect((listOther.json() as { id: string }[]).map((r) => r.id)).not.toContain(createdBody.id);

        const crossGet = await app.inject({
            method: "GET",
            url: `/resumes/${createdBody.id}`,
            headers: bearer(other.token)
        });
        expect(crossGet.statusCode).toBe(404);

        const updated = await app.inject({
            method: "PUT",
            url: `/resumes/${createdBody.id}`,
            headers: bearer(owner.token),
            payload: { title: "CV Renomeado", data }
        });
        expect(updated.statusCode).toBe(200);
        expect((updated.json() as { title: string }).title).toBe("CV Renomeado");

        const anonymous = await app.inject({ method: "GET", url: "/resumes" });
        expect(anonymous.statusCode).toBe(401);

        const removed = await app.inject({
            method: "DELETE",
            url: `/resumes/${createdBody.id}`,
            headers: bearer(owner.token)
        });
        expect(removed.statusCode).toBe(204);

        const afterDelete = await app.inject({
            method: "GET",
            url: `/resumes/${createdBody.id}`,
            headers: bearer(owner.token)
        });
        expect(afterDelete.statusCode).toBe(404);
    });
});
