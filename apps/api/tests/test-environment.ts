
export function assertTestEnvironment(): void {
    const database = new URL(
        process.env.DATABASE_URL ??
        "postgresql://invalid"
    );

    const redis = new URL(
        process.env.REDIS_URL ??
        "redis://invalid"
    );

    const localHosts = [
        "localhost",
        "127.0.0.1"
    ];

    if (
        process.env.NODE_ENV !== "test" ||

        database.pathname !== "/ecommerce_test" ||

        !localHosts.includes(database.hostname) ||

        !localHosts.includes(redis.hostname) ||

        redis.pathname !== "/15" ||

        process.env.KAFKA_TOPIC_PREFIX !==
        "ecommerce-test" ||

        process.env.QUEUE_PREFIX !==
        "ecommerce-test" ||

        process.env.SOCKET_REDIS_KEY !==
        "ecommerce-test-socket" ||

        process.env.KAFKA_BROKERS !==
        "localhost:9092" ||

        !process.env.KAFKA_CONSUMER_GROUP
            ?.startsWith("ecommerce-test-")
    ) {
        throw new Error(
            "Tests require isolated local infrastructure"
        );
    }
}

export async function waitFor(
    condition: () => Promise<boolean>,
    timeoutMs = 15000
): Promise<void> {
    const deadline =
        Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        if (await condition()) {
            return;
        }

        await new Promise(
            resolve => setTimeout(resolve, 100)
        );
    }

    throw new Error(
        "Condition did not become true before timeout"
    );
}
