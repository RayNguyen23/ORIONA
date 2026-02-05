const db = require("../config/db");

exports.getActiveGhostEvent = async (req, res) => {
  try {
    // For now, return null (no active events)
    // TODO: Implement ghost events system
    res.json(null);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Error fetching active ghost event" });
  }
};
