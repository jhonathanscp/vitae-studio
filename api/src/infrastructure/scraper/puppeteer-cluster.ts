import PuppeteerExtra from "puppeteer-extra";
import PuppeteerStealthMode from "puppeteer-extra-plugin-stealth";
import { Cluster } from "puppeteer-cluster";
import type { LaunchOptions } from "puppeteer";
import env from "../../config/env";

let stealthApplied = false;

export class ClusterHolder {
    private cluster: Cluster | null = null;

    constructor(private readonly options: LaunchOptions = {}) {}

    async start(): Promise<void> {
        if (this.cluster !== null) {
            throw new Error("O Cluster já se encontra inicializado.");
        }
        if (!stealthApplied) {
            PuppeteerExtra.use(PuppeteerStealthMode());
            stealthApplied = true;
        }
        this.cluster = await Cluster.launch({
            puppeteer: PuppeteerExtra,
            puppeteerOptions: this.options
        });
    }

    getCluster(): Cluster {
        if (this.cluster === null) {
            throw new Error("Cluster deve ser inicializado anteriormente.");
        }
        return this.cluster;
    }

    async close(): Promise<void> {
        if (this.cluster !== null) {
            await this.cluster.close();
            this.cluster = null;
        }
    }
}

let holderInstance: ClusterHolder | null = null;

export function getClusterHolder(): ClusterHolder {
    if (holderInstance === null) {
        holderInstance = new ClusterHolder({
            headless: env.PUPPETEER_HEADLESS,
            executablePath:
                process.env.PUPPETEER_EXECUTABLE_PATH || env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/chromium",
            args: [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu"
            ]
        });
    }
    return holderInstance;
}

export async function getClusterInstance(): Promise<Cluster> {
    const holder = getClusterHolder();
    try {
        return holder.getCluster();
    } catch {
        await holder.start();
        return holder.getCluster();
    }
}

export async function shutdownCluster(): Promise<void> {
    if (holderInstance !== null) {
        await holderInstance.close();
    }
}
