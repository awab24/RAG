const express = require("express");
const {
  listConversations,
  saveConversation,
  updateConversation,
} = require("../controllers/conversationController");

const router = express.Router();

router.get("/", listConversations);
router.post("/", saveConversation);
router.put("/:id", updateConversation);

module.exports = router;
