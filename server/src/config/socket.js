const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { getPubSubClients } = require("./redis");

/**
 * ORIONA SOCKET CONFIGURATION
 * Quản lý kết nối thời gian thực và xác thực người dùng qua Socket.
 * With REDIS_URL: uses Redis adapter for multi-node scaling (1M users).
 */

let io;

const initSocket = async (server) => {
  io = new Server(server, {
    cors: {
      origin: "*", // Trong sản xuất, hãy thay bằng domain của Next.js app
      methods: ["GET", "POST"],
    },
    pingTimeout: 60000,
    bufferSize: 1e6,
  });

  if (process.env.REDIS_URL) {
    try {
      const { createAdapter } = require("@socket.io/redis-adapter");
      const { pubClient, subClient } = await getPubSubClients();
      if (pubClient && subClient) {
        io.adapter(createAdapter(pubClient, subClient));
        console.log("[SOCKET] Redis adapter attached (multi-node).");
      }
    } catch (err) {
      console.error("[SOCKET] Redis adapter failed:", err.message);
    }
  }

  // Middleware: Xác thực JWT khi người dùng kết nối socket
  io.use((socket, next) => {
    const token = socket.handshake.query.token;

    if (!token) {
      // Cho phép khách (Guest) kết nối để xem giá nhưng không nhận được ví
      socket.userId = null;
      return next();
    }

    const secret = process.env.JWT_SECRET;
    const isProd = process.env.NODE_ENV === "production";
    if (isProd && (!secret || secret.trim() === "" || secret === "ORIONA_SECRET")) {
      return next(new Error("Invalid token"));
    }
    try {
      const decoded = jwt.verify(token, secret || "ORIONA_SECRET");
      socket.userId = decoded.id; // Gắn ID người dùng vào socket
      next();
    } catch (err) {
      console.error("[SOCKET] Auth Error:", err.message);
      // Vẫn cho kết nối nhưng với tư cách Guest
      socket.userId = null;
      next();
    }
  });

  io.on("connection", (socket) => {
    // Nếu là người dùng đã đăng nhập, cho họ vào một "phòng" riêng biệt (Private Room)
    if (socket.userId) {
      socket.join(`user_${socket.userId}`);
    }

    socket.on("disconnect", () => {});
  });

  return io;
};

// Hàm bổ trợ để gửi dữ liệu từ các Controller/Service khác
const getIO = () => {
  if (!io) {
    throw new Error("Socket.io chưa được khởi tạo!");
  }
  return io;
};

module.exports = { initSocket, getIO };
