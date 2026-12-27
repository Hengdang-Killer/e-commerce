
export const QUEUE_NAMES = {
    NOTIFICATIONS: "notifications",
    RESERVATION_EXPIRY: "reservation-expiry"
} as const;

export const JOB_NAMES = {
    SEND_NOTIFICATION: "send-notification",
    EXPIRE_RESERVATION: "expire-reservation"
} as const;

export interface NotificationJobData {
    eventId: string;
}

export interface ExpirationJobData {
    orderId: string;
}
