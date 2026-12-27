
import { z } from "zod";

const eventTypeSchema = z.enum([
    "ORDER_CREATED",
    "ORDER_CONFIRMED",
    "ORDER_CANCELLED",
    "ORDER_EXPIRED"
]);

const commonPayloadSchema = z.object({
    version: z.literal(1),

    orderId: z.string().uuid(),
    userId: z.string().uuid(),

    totalAmount: z.string()
        .regex(/^\d+\.\d{2}$/),

    currency: z.literal("INR"),
    occurredAt: z.string().datetime()
});

const createdPayloadSchema =
    commonPayloadSchema.extend({
        status: z.literal("PENDING"),

        expiresAt: z.string().datetime(),

        items: z.array(
            z.object({
                productId: z.string().uuid(),

                quantity: z.number()
                    .int()
                    .positive(),

                unitPrice: z.string()
                    .regex(/^\d+\.\d{2}$/)
            })
        ).min(1)
    });

const confirmedPayloadSchema =
    commonPayloadSchema.extend({
        status: z.literal("CONFIRMED")
    });

const cancelledPayloadSchema =
    commonPayloadSchema.extend({
        status: z.literal("CANCELLED")
    });

const expiredPayloadSchema =
    commonPayloadSchema.extend({
        status: z.literal("FAILED")
    });

const envelopeSchema = z.object({
    eventId: z.string().uuid(),
    orderId: z.string().uuid(),
    createdAt: z.string().datetime()
});

export const orderEventSchema =
    z.discriminatedUnion("eventType", [
        envelopeSchema.extend({
            eventType: z.literal("ORDER_CREATED"),
            payload: createdPayloadSchema
        }),

        envelopeSchema.extend({
            eventType: z.literal("ORDER_CONFIRMED"),
            payload: confirmedPayloadSchema
        }),

        envelopeSchema.extend({
            eventType: z.literal("ORDER_CANCELLED"),
            payload: cancelledPayloadSchema
        }),

        envelopeSchema.extend({
            eventType: z.literal("ORDER_EXPIRED"),
            payload: expiredPayloadSchema
        })
    ]).refine(
        event =>
            event.orderId === event.payload.orderId,

        {
            message: "Order ID does not match payload"
        }
    );

export type OrderEventEnvelope =
    z.infer<typeof orderEventSchema>;

export type OrderEventType =
    z.infer<typeof eventTypeSchema>;
