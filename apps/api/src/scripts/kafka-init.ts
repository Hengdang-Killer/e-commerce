
import {
    kafkaAdminService
} from "../infrastructure/kafka/kafka.admin.js";

async function main(): Promise<void> {
    try {
        await kafkaAdminService.initialize();
    } catch (error) {
        console.error(
            "Kafka initialization failed:",
            error
        );

        process.exitCode = 1;
    }
}

void main();
