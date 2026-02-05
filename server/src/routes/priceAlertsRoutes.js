const express = require("express");
const router = express.Router();
const priceAlertsController = require("../controllers/priceAlertsController");
const { authMiddleware } = require("../middleware/authMiddleware");

router.use(authMiddleware);

router.get("/", priceAlertsController.list);
router.post("/", priceAlertsController.create);
router.delete("/:id", priceAlertsController.delete);

module.exports = router;
