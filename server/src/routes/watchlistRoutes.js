const express = require("express");
const router = express.Router();
const watchlistController = require("../controllers/watchlistController");
const { authMiddleware } = require("../middleware/authMiddleware");

router.use(authMiddleware);

router.get("/", watchlistController.list);
router.post("/", watchlistController.add);
router.delete("/:assetId", watchlistController.remove);
router.get("/check/:assetId", watchlistController.check);

module.exports = router;
