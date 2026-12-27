
import {
    io
} from "socket.io-client";

const token = process.argv[2];

if (!token) {
    console.error(
        "Usage: socket-client <access-token>"
    );

    process.exit(1);
}

const socket = io(
    "http://localhost:4000",

    {
        transports: ["websocket"],

        auth: {
            token
        },

        reconnection: false
    }
);

socket.on("connect", () => {
    console.log("Socket connected");
});

socket.on("socket.ready", data => {
    console.log("Socket authenticated:", data);
});

socket.on("notification.created", data => {
    console.log(
        "Notification received:",
        JSON.stringify(data, null, 2)
    );
});

socket.on("order.updated", data => {
    console.log(
        "Order update received:",
        JSON.stringify(data, null, 2)
    );
});

socket.on("auth.expired", data => {
    console.log("Authentication expired:", data);
});

socket.on("connect_error", error => {
    console.error(
        "Socket connection failed:",
        error.message
    );

    socket.disconnect();
    process.exitCode = 1;
});

socket.on("disconnect", reason => {
    console.log("Socket disconnected:", reason);
});

process.on("SIGINT", () => {
    socket.disconnect();
});
