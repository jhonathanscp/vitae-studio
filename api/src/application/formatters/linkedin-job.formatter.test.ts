import { describe, it, expect } from "vitest";
import { formatScrapedLinkedinJob } from "./linkedin-job.formatter";

const sampleHtml = `
<main><section>
  <h2>Sobre a vaga</h2>
  <p>Buscamos <strong>Engenheiro de Software</strong> para atuar com Node.js &amp; TypeScript.</p>
  <ul><li>APIs REST</li><li>PostgreSQL</li></ul>
  <a href="/company/acme">Acme Tech</a>
</section></main>`;

describe("formatScrapedLinkedinJob (LinkedIn -> NormalizedJobDescription)", () => {
    it("limpa o HTML em texto integral e extrai empresa do link", () => {
        const result = formatScrapedLinkedinJob({ linkedinJobId: "123", rawHtml: sampleHtml });
        expect(result.jobDescription).toContain("Engenheiro de Software");
        expect(result.jobDescription).toContain("Node.js & TypeScript");
        expect(result.jobDescription).not.toContain("<strong>");
        expect(result.company).toBe("Acme Tech");
    });

    it("ignora heading genérico ('Sobre a vaga') e usa fallback com o ID", () => {
        const result = formatScrapedLinkedinJob({ linkedinJobId: "999", rawHtml: sampleHtml });
        expect(result.roleTitle).toBe("Vaga de LinkedIn #999");
    });

    it("prioriza título/empresa vindos do DOM pelo scraper", () => {
        const result = formatScrapedLinkedinJob({
            linkedinJobId: "42",
            rawHtml: sampleHtml,
            roleTitle: "Tech Lead",
            company: "Globex"
        });
        expect(result.roleTitle).toBe("Tech Lead");
        expect(result.company).toBe("Globex");
    });

    it("extrai h1 como título quando presente", () => {
        const html = `<h1>Analista de Dados</h1><p>SQL e dashboards.</p>`;
        const result = formatScrapedLinkedinJob({ linkedinJobId: "7", rawHtml: html });
        expect(result.roleTitle).toBe("Analista de Dados");
    });
});
