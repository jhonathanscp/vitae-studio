import type { CVData, ItemCuration, TargetedCuration } from "../../domain/resume/resume.types";
import type { NormalizedJobDescription } from "../../domain/jobs/normalized-job-description.types";
import { enrichedCVSchema } from "../schemas/cv.schema";
import { pruneCurationToFitA4 } from "../resume/a4-density-pruner";
import { stripTechQuotes, stripBulletPrefixes } from "./json-repair";
import { logger } from "../../shared/logger";

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
    return value !== null && typeof value === "object" ? (value as JsonRecord) : {};
}

function asRecordArray(value: unknown): JsonRecord[] {
    return Array.isArray(value) ? value.map((item) => asRecord(item)) : [];
}

/** Item de curadoria: null/undefined viram null; primitivos viram {} (truthy, como no comportamento legado). */
function asCurationItem(value: unknown): JsonRecord | null {
    if (value === null || value === undefined) return null;
    return typeof value === "object" ? (value as JsonRecord) : {};
}

function asCurationItems(value: unknown): (JsonRecord | null)[] {
    return Array.isArray(value) ? value.map((item) => asCurationItem(item)) : [];
}

const VALID_LANGUAGE_LEVELS = new Set(["Nativo", "Fluente", "Avançado", "Intermediário", "Básico"]);

export function normalizeLanguageLevel(rawLevel: unknown): string {
    const val = typeof rawLevel === "string" ? rawLevel.trim() : "";
    if (VALID_LANGUAGE_LEVELS.has(val)) {
        return val;
    }

    const lower = val.toLowerCase();
    if (lower.includes("nativ") || lower.includes("matern") || lower.includes("native") || lower.includes("mother")) {
        return "Nativo";
    }
    if (lower.includes("fluent") || lower.includes("c2") || lower.includes("proficien")) {
        return "Fluente";
    }
    if (lower.includes("avan") || lower.includes("c1") || lower.includes("advanced")) {
        return "Avançado";
    }
    if (lower.includes("básic") || lower.includes("basic") || lower.includes("iniciante") || lower.includes("a1") || lower.includes("a2") || lower.includes("leitura")) {
        return "Básico";
    }
    return "Intermediário";
}

export function normalizeSocialUrl(rawUrl: unknown): string {
    if (typeof rawUrl !== "string") return "";
    return rawUrl
        .trim()
        .replace(/^https?:\/\//i, "")
        .replace(/^www\./i, "")
        .replace(/\/+$/, "");
}

export function normalizeEndDate(rawDate: unknown): string {
    if (typeof rawDate !== "string") return "";
    const trimmed = rawDate.trim();
    const lower = trimmed.toLowerCase();
    if (
        lower === "atual" ||
        lower === "atualmente" ||
        lower === "presente" ||
        lower === "present" ||
        lower === "current" ||
        lower === "em andamento" ||
        lower === "até o momento"
    ) {
        return "";
    }
    return trimmed;
}

export function normalizeExtractedCV(raw: unknown): Omit<CVData, "style"> {
    // Fronteira de JSON não tipado retornado pelo provedor de IA.
    const rawJson = asRecord(raw);
    const asStr = (val: unknown, fallback = ""): string =>
        typeof val === "string" ? val.trim() : val != null ? String(val).trim() : fallback;

    const nowTag = Date.now();
    const personalRaw = asRecord(rawJson.personal);
    const personal = {
        fullName: asStr(personalRaw.fullName),
        title: asStr(personalRaw.title),
        email: asStr(personalRaw.email),
        phone: asStr(personalRaw.phone),
        location: asStr(personalRaw.location),
        linkedin: normalizeSocialUrl(personalRaw.linkedin),
        github: normalizeSocialUrl(personalRaw.github)
    };

    const experience = Array.isArray(rawJson.experience)
        ? asRecordArray(rawJson.experience)
            .filter((item) => item && (item.company || item.role || item.description))
            .map((item, idx: number) => ({
                id: `exp-${nowTag}-${idx + 1}`,
                company: asStr(item?.company),
                role: asStr(item?.role),
                location: asStr(item?.location),
                startDate: asStr(item?.startDate),
                endDate: normalizeEndDate(item?.endDate),
                description: asStr(item?.description)
            }))
        : [];

    const education = Array.isArray(rawJson.education)
        ? asRecordArray(rawJson.education)
            .filter((item) => item && (item.institution || item.degree))
            .map((item, idx: number) => ({
                id: `edu-${nowTag}-${idx + 1}`,
                institution: asStr(item?.institution),
                degree: asStr(item?.degree),
                startDate: asStr(item?.startDate),
                endDate: normalizeEndDate(item?.endDate),
                description: asStr(item?.description)
            }))
        : [];

    const projects = Array.isArray(rawJson.projects)
        ? asRecordArray(rawJson.projects)
            .filter((item) => item && (item.name || item.description || item.role))
            .map((item, idx: number) => ({
                id: `proj-${nowTag}-${idx + 1}`,
                name: asStr(item?.name),
                role: asStr(item?.role),
                link: normalizeSocialUrl(item?.link),
                startDate: asStr(item?.startDate),
                endDate: normalizeEndDate(item?.endDate),
                description: asStr(item?.description)
            }))
        : [];

    const certificates = Array.isArray(rawJson.certificates)
        ? asRecordArray(rawJson.certificates)
            .filter((item) => item && item.name)
            .map((item, idx: number) => ({
                id: `cert-${nowTag}-${idx + 1}`,
                name: asStr(item?.name),
                organization: asStr(item?.organization),
                date: asStr(item?.date)
            }))
        : [];

    const languages = Array.isArray(rawJson.languages)
        ? asRecordArray(rawJson.languages)
            .filter((item) => item && item.name)
            .map((item, idx: number) => ({
                id: `lang-${nowTag}-${idx + 1}`,
                name: asStr(item?.name),
                level: normalizeLanguageLevel(item?.level)
            }))
        : [];

    const skills: string[] = Array.isArray(rawJson.skills)
        ? Array.from(
            new Set(
                (rawJson.skills as unknown[])
                    .map((s: unknown) => asStr(s))
                    .filter((s: string) => s.length > 0)
            )
        )
        : [];

    const candidate = {
        personal,
        objective: asStr(rawJson.objective),
        experience,
        education,
        projects,
        certificates,
        skills,
        languages
    };

    return enrichedCVSchema.parse(candidate);
}

function normalizeTailoredText(rawDesc: unknown, fallback: string, cleanPrefixes = true): string {
    let text = "";
    if (Array.isArray(rawDesc)) {
        text = rawDesc
            .map(item => (typeof item === "string" ? item.trim() : ""))
            .filter(Boolean)
            .map(line => (line.startsWith("•") || line.startsWith("-") ? line : `• ${line}`))
            .join("\n");
    } else if (typeof rawDesc === "string" && rawDesc.trim()) {
        text = rawDesc.trim();
    }

    if (!text) return fallback;

    text = stripTechQuotes(text);
    if (cleanPrefixes) {
        text = stripBulletPrefixes(text);
    }
    return text.trim() || fallback;
}

export function normalizeCuratedResult(
    raw: unknown,
    originalCv: CVData,
    job: NormalizedJobDescription
): TargetedCuration {
    const rawJson = asRecord(raw);
    // Log interno de diagnóstico do bloco _ats_mapping e remoção imediata antes de salvar/retornar
    if (rawJson?._ats_mapping && typeof rawJson._ats_mapping === "object") {
        logger.debug(
            { atsMapping: rawJson._ats_mapping },
            "[ATS Curation] Internal _ats_mapping plan captured (stripped from persisted TargetedCuration)"
        );
    }

    const matchScore = typeof rawJson?.matchScore === "number" && !Number.isNaN(rawJson.matchScore)
        ? Math.min(100, Math.max(0, Math.round(rawJson.matchScore)))
        : 80;

    const matchedKeywords = Array.isArray(rawJson?.matchedKeywords)
        ? rawJson.matchedKeywords.map((k: unknown) => stripTechQuotes(String(k || "").trim())).filter(Boolean)
        : [];

    const missingKeywords = Array.isArray(rawJson?.missingKeywords)
        ? rawJson.missingKeywords.map((k: unknown) => stripTechQuotes(String(k || "").trim())).filter(Boolean)
        : [];

    const rawTitle = rawJson.tailoredTitle ?? asRecord(rawJson.personal).title;
    const tailoredTitle = typeof rawTitle === "string" && rawTitle.trim()
        ? stripTechQuotes(rawTitle.trim())
        : undefined;

    const rawObjective = rawJson?.tailoredObjective ?? rawJson?.objective;
    const tailoredObjective = typeof rawObjective === "string" && rawObjective.trim()
        ? stripTechQuotes(rawObjective.trim())
        : originalCv.objective;

    // Experience curation (suporta chave 'experienceCuration' ou 'experience', lookup por ID, empresa ou índice)
    const expMap: Record<string, ItemCuration> = {};
    const rawExpList = asCurationItems(
        Array.isArray(rawJson.experienceCuration) ? rawJson.experienceCuration : rawJson.experience
    );
    const rawExpLookup = new Map<string, JsonRecord>();
    for (const item of rawExpList) {
        if (item && item.id != null) {
            rawExpLookup.set(String(item.id).trim(), item);
        }
    }

    originalCv.experience.forEach((exp, idx) => {
        let found = rawExpLookup.get(exp.id);
        if (!found && rawExpList.length > 0) {
            const candidateByCompany = exp.company
                ? rawExpList.find((it) => {
                    const company = it?.company;
                    return typeof company === "string" &&
                        company.trim().toLowerCase() === exp.company.trim().toLowerCase();
                })
                : undefined;
            found = candidateByCompany ?? (rawExpList.length === originalCv.experience.length ? (rawExpList[idx] ?? undefined) : undefined);
        }

        if (found) {
            expMap[exp.id] = {
                included: found.included !== undefined ? Boolean(found.included) : idx < 3,
                relevanceScore: typeof found.relevanceScore === "number" ? found.relevanceScore : (idx < 2 ? 90 : 50),
                tailoredDescription: normalizeTailoredText(found.tailoredDescription ?? found.description, exp.description, true)
            };
        } else {
            expMap[exp.id] = {
                included: idx < 2,
                relevanceScore: idx < 2 ? 80 : 40,
                tailoredDescription: exp.description
            };
        }
    });

    // Project curation (suporta 'projectCuration' ou 'projects', lookup por ID, nome ou índice)
    const projMap: Record<string, ItemCuration> = {};
    const rawProjList = asCurationItems(
        Array.isArray(rawJson.projectCuration) ? rawJson.projectCuration : rawJson.projects
    );
    const rawProjLookup = new Map<string, JsonRecord>();
    for (const item of rawProjList) {
        if (item && item.id != null) {
            rawProjLookup.set(String(item.id).trim(), item);
        }
    }

    (originalCv.projects || []).forEach((proj, idx) => {
        let found = rawProjLookup.get(proj.id);
        if (!found && rawProjList.length > 0) {
            const candidateByName = proj.name
                ? rawProjList.find((it) => {
                    const name = it?.name;
                    return typeof name === "string" &&
                        name.trim().toLowerCase() === proj.name.trim().toLowerCase();
                })
                : undefined;
            found = candidateByName ?? (rawProjList.length === (originalCv.projects || []).length ? (rawProjList[idx] ?? undefined) : undefined);
        }

        if (found) {
            projMap[proj.id] = {
                included: found.included !== undefined ? Boolean(found.included) : idx < 2,
                relevanceScore: typeof found.relevanceScore === "number" ? found.relevanceScore : (idx < 2 ? 85 : 50),
                tailoredDescription: normalizeTailoredText(found.tailoredDescription ?? found.description, proj.description, false)
            };
        } else {
            projMap[proj.id] = {
                included: idx < 2,
                relevanceScore: idx < 2 ? 75 : 40,
                tailoredDescription: proj.description
            };
        }
    });

    // Education curation
    const eduMap: Record<string, ItemCuration> = {};
    const rawEduList = asCurationItems(
        Array.isArray(rawJson.educationCuration) ? rawJson.educationCuration : rawJson.education
    );
    const rawEduLookup = new Map<string, JsonRecord>();
    for (const item of rawEduList) {
        if (item && item.id != null) {
            rawEduLookup.set(String(item.id).trim(), item);
        }
    }

    originalCv.education.forEach((edu, idx) => {
        const found = rawEduLookup.get(edu.id) ?? (rawEduList.length === originalCv.education.length ? (rawEduList[idx] ?? undefined) : undefined);
        eduMap[edu.id] = {
            included: found ? Boolean(found.included) : idx === 0,
            relevanceScore: found && typeof found.relevanceScore === "number" ? found.relevanceScore : 90
        };
    });

    // Certificates curation
    const certMap: Record<string, ItemCuration> = {};
    const rawCertList = asCurationItems(
        Array.isArray(rawJson.certificateCuration) ? rawJson.certificateCuration : rawJson.certificates
    );
    const rawCertLookup = new Map<string, JsonRecord>();
    for (const item of rawCertList) {
        if (item && item.id != null) {
            rawCertLookup.set(String(item.id).trim(), item);
        }
    }

    originalCv.certificates.forEach((cert, idx) => {
        const found = rawCertLookup.get(cert.id) ?? (rawCertList.length === originalCv.certificates.length ? (rawCertList[idx] ?? undefined) : undefined);
        certMap[cert.id] = {
            included: found ? Boolean(found.included) : idx < 2,
            relevanceScore: found && typeof found.relevanceScore === "number" ? found.relevanceScore : 70
        };
    });

    // Selected skills (12 a 16 competências ordenadas por aderência)
    const rawSkillsSource = Array.isArray(rawJson?.selectedSkills)
        ? rawJson.selectedSkills
        : Array.isArray(rawJson?.skills)
        ? rawJson.skills
        : [];
    const rawSkills = rawSkillsSource
        .map((s: unknown) => stripTechQuotes(String(s || "").trim()))
        .filter(Boolean);
    const selectedSkills = rawSkills.length > 0 ? rawSkills.slice(0, 16) : originalCv.skills.slice(0, 14);

    // Objeto limpo sem _ats_mapping
    const rawResult: TargetedCuration = {
        jobTitle: job.roleTitle,
        company: job.company,
        matchScore,
        matchedKeywords,
        missingKeywords,
        tailoredTitle,
        tailoredObjective,
        experience: expMap,
        projects: projMap,
        education: eduMap,
        certificates: certMap,
        selectedSkills
    };

    // Equilíbrio visual de 1 página A4 (85%-95%) e poda progressiva apenas se > 98%
    const { curation: balancedCuration, estimatedHeight, fillPercentage, prunedLevelsApplied, spacing } =
        pruneCurationToFitA4(originalCv, rawResult);

    logger.info(
        { estimatedHeight, fillPercentage, spacing, prunedLevelsApplied },
        "[A4 Density Balance] Curated resume calibrated for 1-page A4"
    );

    return balancedCuration;
}
