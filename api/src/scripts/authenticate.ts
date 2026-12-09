import fs from "node:fs/promises";
import puppeteer from "puppeteer";
import env from "../config/env";

/**
 * Coleta manual de cookies do LinkedIn: abre um navegador visível na
 * página de login; após autenticar e pressionar Enter, os cookies são
 * salvos em `RESOURCES_DIR/linkedin_<timestamp>.json`.
 * Uso (dev local, requer display): npm run authenticate
 */
export async function authenticate(): Promise<void> {
    const browser = await puppeteer.launch({
        headless: false,
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/chromium",
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
    });

    try {
        const page = await browser.newPage();
        await page.goto(env.LINKEDIN_LOGIN_PAGE);

        console.log("Depois de autenticado, pressione qualquer tecla.");
        await new Promise<void>((resolve) => {
            process.stdin.once("data", () => resolve());
        });

        const cookies = await browser.cookies();
        await fs.mkdir(env.RESOURCES_DIR, { recursive: true });
        const cookiesPathname = `${env.RESOURCES_DIR}/linkedin_${Date.now()}.json`;
        await fs.writeFile(cookiesPathname, JSON.stringify(cookies));
        console.log(`Cookies salvos no diretório ${cookiesPathname}`);
        await page.close();
    } finally {
        await browser.close();
    }
}

authenticate()
    .catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
