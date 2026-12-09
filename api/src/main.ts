import { createComposition } from "./composition";
import { startHttpServer } from "./presentation/http/create-http-server";
import { logger } from "./shared/logger";

async function main(): Promise<void> {
    const composition = createComposition();

    try {
        await composition.initialize();
        composition.queueManager.startWorkers(composition.workerHandlers);
        logger.info("Workers do BullMQ inicializados com sucesso.");

        await startHttpServer(composition);

        const handleShutdown = async (signal: string): Promise<void> => {
            logger.info(`Recebido sinal de encerramento ${signal}. Finalizando recursos...`);
            await composition.shutdown();
            logger.info("Todos os recursos foram limpos. Encerrando processo.");
            process.exit(0);
        };

        process.on("SIGINT", () => handleShutdown("SIGINT"));
        process.on("SIGTERM", () => handleShutdown("SIGTERM"));
    } catch (error) {
        logger.error(error, "Falha ao inicializar a aplicação:");
        await composition.shutdown();
        process.exit(1);
    }
}

main();
