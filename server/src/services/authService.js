const userModel = require("../models/userModel");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

/**
 * ORIONA AUTH SERVICE
 * Xử lý Business Logic cho hệ thống định danh và bảo mật
 */

class AuthService {
  // 1. Logic Đăng ký (Xử lý băm mật khẩu và khởi tạo ví)
  async registerUser(email, password) {
    // Kiểm tra xem user đã tồn tại chưa
    const existingUser = await userModel.findByEmail(email);
    if (existingUser) {
      throw new Error("Email này đã được đăng ký hệ thống.");
    }

    // Băm mật khẩu (Salt round = 10)
    const hashedPassword = await bcrypt.hash(password, 10);

    // Tạo user mới thông qua Model
    const userId = await userModel.create({
      email,
      password: hashedPassword,
      initialBalance: 5000.0, // Vốn khởi tạo trải nghiệm
    });

    return { userId, email };
  }

  // 2. Logic Đăng nhập (Xác thực và tạo JWT)
  async loginUser(email, password) {
    const user = await userModel.findByEmail(email);

    if (!user) {
      throw new Error("Tài khoản không tồn tại.");
    }

    // Kiểm tra mật khẩu
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new Error("Mật khẩu không chính xác.");
    }

    // Tạo JWT Token chứa thông tin phân quyền
    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET || "ORIONA_SECRET",
      { expiresIn: "24h" },
    );

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        balance: user.balance,
      },
    };
  }

  // 3. Logic Reset tài khoản (Khôi phục trạng thái ban đầu)
  async resetAccount(userId) {
    // Đây là một quy trình phức tạp, Service sẽ điều phối Model
    // Xóa portfolio, reset balance, reset earnings
    await userModel.resetUserWallet(userId, 5000.0);

    return { message: "Tài khoản đã được khôi phục về trạng thái ban đầu." };
  }
}

module.exports = new AuthService();
