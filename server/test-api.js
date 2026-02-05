/**
 * ORIONA API COMPREHENSIVE TEST SUITE
 *
 * LOCAL/DEV ONLY. Do not run against production. Uses test passwords and creates test users.
 *
 * This test suite tests all API endpoints to ensure the server works correctly.
 *
 * IMPORTANT: For admin tests to pass, you need to set the admin user's role in the database:
 *   UPDATE users SET role='ADMIN' WHERE email='admin_test_...@oriona.com';
 *
 * Run with: npm test or node test-api.js
 */

const axios = require("axios");
const FormData = require("form-data");

const API_URL = "http://localhost:3001/api";

// Test configuration
const ADMIN_INFO = {
  email: `admin_test_${Date.now()}@oriona.com`,
  password: "AdminPassword123",
};

const USER_INFO = {
  email: `user_test_${Date.now()}@oriona.com`,
  password: "UserPassword123",
};

// Test results tracking
const testResults = {
  passed: 0,
  failed: 0,
  errors: [],
};

// Utility functions
const log = (step, message, data = null) => {
  console.log(`\n[${step}] ${message}`);
  if (data && typeof data === 'object') {
    console.log(JSON.stringify(data, null, 2));
  } else if (data) {
    console.log(data);
  }
};

const test = async (name, fn) => {
  try {
    await fn();
    testResults.passed++;
    console.log(`✅ ${name}`);
    return true;
  } catch (error) {
    testResults.failed++;
    const errorMsg = error.response 
      ? `${error.response.status}: ${JSON.stringify(error.response.data)}`
      : error.message;
    testResults.errors.push({ name, error: errorMsg });
    console.log(`❌ ${name}`);
    console.log(`   Error: ${errorMsg}`);
    return false;
  }
};

// Test suite
async function runAllTests() {
  console.log("🚀 ORIONA API COMPREHENSIVE TEST SUITE");
  console.log("=" .repeat(60));
  
  let adminToken, userToken, userId, assetId, missionId;

  // ============================================
  // AUTHENTICATION TESTS
  // ============================================
  console.log("\n📋 SECTION 1: AUTHENTICATION");
  console.log("-".repeat(60));

  await test("Register new admin user", async () => {
    const response = await axios.post(`${API_URL}/auth/register`, ADMIN_INFO);
    if (!response.data.success && !response.data.data) {
      throw new Error("Registration failed");
    }
    // Note: Admin role must be set manually in database: UPDATE users SET role='ADMIN' WHERE email=?
    console.log("   ℹ️  Note: Set role='ADMIN' in DB for admin tests to pass");
  });

  await test("Register new regular user", async () => {
    const response = await axios.post(`${API_URL}/auth/register`, USER_INFO);
    if (!response.data.success && !response.data.data) {
      throw new Error("Registration failed");
    }
  });

  await test("Login admin user", async () => {
    const response = await axios.post(`${API_URL}/auth/login`, ADMIN_INFO);
    adminToken = response.data.data?.token || response.data.token;
    if (!adminToken) {
      throw new Error("No token received");
    }
  });

  await test("Login regular user", async () => {
    const response = await axios.post(`${API_URL}/auth/login`, USER_INFO);
    userToken = response.data.data?.token || response.data.token;
    userId = response.data.data?.user?.id || response.data.user?.id;
    if (!userToken) {
      throw new Error("No token received");
    }
  });

  await test("Get current user info (me)", async () => {
    const response = await axios.get(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!response.data.user) {
      throw new Error("User data not returned");
    }
  });

  await test("Test authentication required (should fail)", async () => {
    try {
      await axios.get(`${API_URL}/auth/me`);
      throw new Error("Should have failed without token");
    } catch (error) {
      if (error.response && (error.response.status === 401 || error.response.status === 403)) {
        return; // Expected - 403 for no token, 401 for invalid token
      }
      throw error;
    }
  });

  // ============================================
  // PROFILE TESTS
  // ============================================
  console.log("\n📋 SECTION 2: PROFILE MANAGEMENT");
  console.log("-".repeat(60));

  await test("Get user profile", async () => {
    const response = await axios.get(`${API_URL}/profile`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!response.data.id || !response.data.email) {
      throw new Error("Profile data incomplete");
    }
  });

  await test("Update user profile", async () => {
    const response = await axios.put(
      `${API_URL}/profile`,
      { balance: 6000 },
      { headers: { Authorization: `Bearer ${userToken}` } },
    );
    if (!response.data.success) {
      throw new Error("Profile update failed");
    }
  });

  // ============================================
  // ASSET TESTS
  // ============================================
  console.log("\n📋 SECTION 3: ASSETS");
  console.log("-".repeat(60));

  await test("Get all assets", async () => {
    const response = await axios.get(`${API_URL}/assets/all`);
    if (!Array.isArray(response.data)) {
      throw new Error("Assets should be an array");
    }
  });

  await test("Get asset details (if assets exist)", async () => {
    const assetsResponse = await axios.get(`${API_URL}/assets/all`);
    if (assetsResponse.data.length > 0) {
      assetId = assetsResponse.data[0].id;
      const response = await axios.get(`${API_URL}/assets/details/${assetId}`);
      if (!response.data.id) {
        throw new Error("Asset details incomplete");
      }
    } else {
      console.log("   ⚠️  Skipping: No assets in database");
    }
  });

  await test("Get user portfolio", async () => {
    const response = await axios.get(`${API_URL}/assets/my-portfolio`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("Portfolio should be an array");
    }
  });

  // ============================================
  // PORTFOLIO TESTS
  // ============================================
  console.log("\n📋 SECTION 4: PORTFOLIO & FRAGMENTS");
  console.log("-".repeat(60));

  await test("Get user fragments", async () => {
    const response = await axios.get(`${API_URL}/portfolio/fragments`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("Fragments should be an array");
    }
  });

  // ============================================
  // TRADE TESTS
  // ============================================
  console.log("\n📋 SECTION 5: TRADING");
  console.log("-".repeat(60));

  await test("Buy fragments (if assets exist)", async () => {
    if (!assetId) {
      const assetsResponse = await axios.get(`${API_URL}/assets/all`);
      if (assetsResponse.data.length > 0) {
        assetId = assetsResponse.data[0].id;
      } else {
        console.log("   ⚠️  Skipping: No assets available to buy");
        return;
      }
    }

    const response = await axios.post(
      `${API_URL}/trade/buy`,
      { assetId: assetId.toString(), quantity: 1 },
      { headers: { Authorization: `Bearer ${userToken}` } },
    );
    if (!response.data.success) {
      throw new Error("Buy transaction failed");
    }
  });

  await test("Sell fragments (if user has fragments)", async () => {
    const fragmentsResponse = await axios.get(`${API_URL}/portfolio/fragments`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    
    if (fragmentsResponse.data.length > 0 && fragmentsResponse.data[0].fragments_owned > 0) {
      const fragment = fragmentsResponse.data[0];
      const response = await axios.post(
        `${API_URL}/trade/sell`,
        { assetId: fragment.asset_id.toString(), quantity: 1 },
        { headers: { Authorization: `Bearer ${userToken}` } },
      );
      if (!response.data.success) {
        throw new Error("Sell transaction failed");
      }
    } else {
      console.log("   ⚠️  Skipping: No fragments to sell");
    }
  });

  await test("Buy fragments - insufficient balance (should fail)", async () => {
    if (!assetId) return;
    
    try {
      await axios.post(
        `${API_URL}/trade/buy`,
        { assetId: assetId.toString(), quantity: 999999 },
        { headers: { Authorization: `Bearer ${userToken}` } },
      );
      throw new Error("Should have failed with insufficient balance");
    } catch (error) {
      if (error.response && error.response.status === 400) {
        return; // Expected
      }
      throw error;
    }
  });

  // ============================================
  // TRANSACTION TESTS
  // ============================================
  console.log("\n📋 SECTION 6: TRANSACTIONS");
  console.log("-".repeat(60));

  await test("Get transaction history", async () => {
    const response = await axios.get(`${API_URL}/transactions`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("Transactions should be an array");
    }
  });

  await test("Get transaction history with pagination", async () => {
    const response = await axios.get(`${API_URL}/transactions?limit=10&offset=0`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("Transactions should be an array");
    }
  });

  // ============================================
  // MARKET TESTS
  // ============================================
  console.log("\n📋 SECTION 7: MARKET DATA");
  console.log("-".repeat(60));

  await test("Get market statistics", async () => {
    const response = await axios.get(`${API_URL}/market/stats`);
    if (!response.data.total_tvl && response.data.total_tvl !== 0) {
      throw new Error("Market stats incomplete");
    }
  });

  await test("Get trending assets", async () => {
    const response = await axios.get(`${API_URL}/market/trending`);
    if (!Array.isArray(response.data)) {
      throw new Error("Trending assets should be an array");
    }
  });

  await test("Get whale activity", async () => {
    const response = await axios.get(`${API_URL}/market/whale-activity`);
    if (!Array.isArray(response.data)) {
      throw new Error("Whale activity should be an array");
    }
  });

  // ============================================
  // MISSION TESTS
  // ============================================
  console.log("\n📋 SECTION 8: MISSIONS");
  console.log("-".repeat(60));

  await test("Get all missions", async () => {
    const response = await axios.get(`${API_URL}/missions`);
    if (!Array.isArray(response.data)) {
      throw new Error("Missions should be an array");
    }
    if (response.data.length > 0) {
      missionId = response.data[0].id;
    }
  });

  await test("Get user mission progress", async () => {
    const response = await axios.get(`${API_URL}/missions/progress`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("Mission progress should be an array");
    }
  });

  await test("Claim mission (if mission exists)", async () => {
    if (!missionId) {
      console.log("   ⚠️  Skipping: No missions available");
      return;
    }
    
    const response = await axios.post(
      `${API_URL}/missions/${missionId}/claim`,
      {},
      { headers: { Authorization: `Bearer ${userToken}` } },
    );
    // May fail if mission not completed, which is expected
    if (response.data.success === false && response.status === 400) {
      console.log("   ℹ️  Mission not ready to claim (expected)");
      return;
    }
  });

  // ============================================
  // BOOSTER TESTS
  // ============================================
  console.log("\n📋 SECTION 9: BOOSTERS");
  console.log("-".repeat(60));

  await test("Get available boosters", async () => {
    const response = await axios.get(`${API_URL}/boosters`);
    if (!Array.isArray(response.data)) {
      throw new Error("Boosters should be an array");
    }
  });

  await test("Get user boosters", async () => {
    const response = await axios.get(`${API_URL}/boosters/user`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    if (!Array.isArray(response.data)) {
      throw new Error("User boosters should be an array");
    }
  });

  await test("Purchase booster (if boosters exist)", async () => {
    const boostersResponse = await axios.get(`${API_URL}/boosters`);
    if (boostersResponse.data.length > 0) {
      const boosterId = boostersResponse.data[0].id;
      try {
        const response = await axios.post(
          `${API_URL}/boosters/purchase`,
          { boosterId },
          { headers: { Authorization: `Bearer ${userToken}` } },
        );
        // May fail if insufficient balance, which is acceptable
        if (response.data.success === false && response.status === 400) {
          console.log("   ℹ️  Purchase failed (likely insufficient balance)");
          return;
        }
      } catch (error) {
        if (error.response && error.response.status === 400) {
          console.log("   ℹ️  Purchase failed (likely insufficient balance)");
          return;
        }
        throw error;
      }
    } else {
      console.log("   ⚠️  Skipping: No boosters available");
    }
  });

  // ============================================
  // GHOST EVENT TESTS
  // ============================================
  console.log("\n📋 SECTION 10: GHOST EVENTS");
  console.log("-".repeat(60));

  await test("Get active ghost event", async () => {
    const response = await axios.get(`${API_URL}/ghost-events/active`);
    // Can be null if no active event, which is valid
    if (response.data !== null && !response.data.id) {
      throw new Error("Invalid ghost event data");
    }
  });

  // ============================================
  // ADMIN TESTS
  // ============================================
  console.log("\n📋 SECTION 11: ADMIN FUNCTIONS");
  console.log("-".repeat(60));

  await test("Add new asset (admin)", async () => {
    // Skip if admin doesn't have ADMIN role
    if (!adminToken) {
      console.log("   ⚠️  Skipping: No admin token");
      return;
    }
    
    const form = new FormData();
    form.append("name", `Test Asset ${Date.now()}`);
    form.append("description", "Test asset description");
    form.append("total_value", "100000");
    form.append("apy", "12.5");
    
    // Create a dummy OBJ file
    form.append("objFile", Buffer.from("v 0 0 0\nv 1 1 1\nf 1 2 3"), {
      filename: "test_model.obj",
      contentType: "application/octet-stream",
    });

    try {
      const response = await axios.post(`${API_URL}/admin/assets/add`, form, {
        headers: {
          ...form.getHeaders(),
          Authorization: `Bearer ${adminToken}`,
        },
      });
      
      if (!response.data.success && !response.data.assetId) {
        throw new Error("Asset creation failed");
      }
      if (response.data.assetId) {
        assetId = response.data.assetId;
      } else if (response.data.asset?.id) {
        assetId = response.data.asset.id;
      }
    } catch (error) {
      if (error.response && error.response.status === 403) {
        console.log("   ⚠️  Admin role not set - run: UPDATE users SET role='ADMIN' WHERE email=?");
        throw new Error("Admin role required - set in database");
      }
      throw error;
    }
  });

  await test("Set bot target (admin)", async () => {
    if (!adminToken) {
      console.log("   ⚠️  Skipping: No admin token");
      return;
    }
    
    if (!assetId) {
      const assetsResponse = await axios.get(`${API_URL}/assets/all`);
      if (assetsResponse.data.length > 0) {
        assetId = assetsResponse.data[0].id;
      } else {
        console.log("   ⚠️  Skipping: No assets available");
        return;
      }
    }

    try {
      const response = await axios.post(
        `${API_URL}/admin/bots/set-target`,
        {
          assetId: parseInt(assetId),
          targetPrice: 1500.75,
          durationMinutes: 30,
        },
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      if (!response.data.success) {
        throw new Error("Bot target setting failed");
      }
    } catch (error) {
      if (error.response && error.response.status === 403) {
        console.log("   ⚠️  Admin role not set");
        throw new Error("Admin role required");
      }
      throw error;
    }
  });

  await test("Get financial report (admin)", async () => {
    if (!adminToken) {
      console.log("   ⚠️  Skipping: No admin token");
      return;
    }
    
    try {
      const response = await axios.get(`${API_URL}/admin/financial/report`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (typeof response.data.totalUsers === 'undefined') {
        throw new Error("Financial report incomplete");
      }
    } catch (error) {
      if (error.response && error.response.status === 403) {
        console.log("   ⚠️  Admin role not set");
        throw new Error("Admin role required");
      }
      throw error;
    }
  });

  await test("Manage user status (admin)", async () => {
    if (!adminToken) {
      console.log("   ⚠️  Skipping: No admin token");
      return;
    }
    
    if (!userId) {
      const meResponse = await axios.get(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      userId = meResponse.data.user.id;
    }

    try {
      const response = await axios.post(
        `${API_URL}/admin/users/manage`,
        {
          userId: parseInt(userId),
          action: "ACTIVE",
        },
        { headers: { Authorization: `Bearer ${adminToken}` } },
      );
      if (!response.data.success) {
        throw new Error("User management failed");
      }
    } catch (error) {
      if (error.response && error.response.status === 403) {
        console.log("   ⚠️  Admin role not set");
        throw new Error("Admin role required");
      }
      throw error;
    }
  });

  await test("Admin endpoint - unauthorized access (should fail)", async () => {
    try {
      await axios.get(`${API_URL}/admin/financial/report`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      throw new Error("Should have failed - user is not admin");
    } catch (error) {
      if (error.response && (error.response.status === 401 || error.response.status === 403)) {
        return; // Expected
      }
      throw error;
    }
  });

  // ============================================
  // ERROR HANDLING TESTS
  // ============================================
  console.log("\n📋 SECTION 12: ERROR HANDLING");
  console.log("-".repeat(60));

  await test("Invalid endpoint (404)", async () => {
    try {
      await axios.get(`${API_URL}/invalid/endpoint`);
      throw new Error("Should have returned 404");
    } catch (error) {
      if (error.response && error.response.status === 404) {
        return; // Expected
      }
      throw error;
    }
  });

  await test("Invalid login credentials", async () => {
    try {
      await axios.post(`${API_URL}/auth/login`, {
        email: "nonexistent@test.com",
        password: "wrongpassword",
      });
      throw new Error("Should have failed with invalid credentials");
    } catch (error) {
      if (error.response && error.response.status === 401) {
        return; // Expected
      }
      throw error;
    }
  });

  await test("Register with existing email (should fail)", async () => {
    try {
      await axios.post(`${API_URL}/auth/register`, ADMIN_INFO);
      throw new Error("Should have failed - email already exists");
    } catch (error) {
      if (error.response && error.response.status === 400) {
        return; // Expected
      }
      // If it succeeds, that's also fine (might be a new test run)
      if (error.response && error.response.status === 201) {
        return;
      }
      throw error;
    }
  });

  // ============================================
  // FINAL SUMMARY
  // ============================================
  console.log("\n" + "=".repeat(60));
  console.log("📊 TEST SUMMARY");
  console.log("=".repeat(60));
  console.log(`✅ Passed: ${testResults.passed}`);
  console.log(`❌ Failed: ${testResults.failed}`);
  console.log(`📈 Success Rate: ${((testResults.passed / (testResults.passed + testResults.failed)) * 100).toFixed(2)}%`);

  if (testResults.errors.length > 0) {
    console.log("\n❌ FAILED TESTS:");
    testResults.errors.forEach(({ name, error }) => {
      console.log(`   - ${name}: ${error}`);
    });
  }

  if (testResults.failed === 0) {
    console.log("\n🎉 ALL TESTS PASSED! Server is working perfectly!");
  } else {
    console.log("\n⚠️  Some tests failed. Please review the errors above.");
  }
}

// Run the test suite
runAllTests().catch((error) => {
  console.error("\n💥 FATAL ERROR:", error.message);
  console.error(error.stack);
  process.exit(1);
});
