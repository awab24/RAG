const mongoose = require("mongoose");
const Conversation = require("../models/ConversationModel");

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return [];

  return messages
    .filter((message) => {
      return (
        message &&
        typeof message === "object" &&
        typeof message.id === "string" &&
        ["user", "assistant"].includes(message.role)
      );
    })
    .map((message) => ({
      id: message.id,
      role: message.role,
      content: String(message.content || ""),
      sources: Array.isArray(message.sources) ? message.sources : undefined,
      error: message.error ? String(message.error) : undefined,
    }));
}

function createTitle(messages) {
  const firstUserMessage = messages.find((message) => message.role === "user" && message.content.trim());
  if (!firstUserMessage) return "New chat";

  return firstUserMessage.content.trim().slice(0, 80);
}

function isObjectId(value) {
  return mongoose.Types.ObjectId.isValid(value);
}

async function listConversations(request, response) {
  try {
    const { userId } = request.query;

    if (!isObjectId(userId)) {
      return response.status(400).json({ message: "A valid userId is required." });
    }

    const conversations = await Conversation.find({ user: userId })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    return response.json(conversations);
  } catch (error) {
    return response.status(500).json({ message: "Could not load conversations." });
  }
}

async function saveConversation(request, response) {
  try {
    const userId = request.body.userId;

    if (!isObjectId(userId)) {
      return response.status(400).json({ message: "A valid userId is required." });
    }

    const messages = cleanMessages(request.body.messages);
    const title = String(request.body.title || createTitle(messages)).trim().slice(0, 120) || "New chat";

    const conversation = await Conversation.create({
      user: userId,
      title,
      messages,
    });

    return response.status(201).json(conversation);
  } catch (error) {
    return response.status(500).json({ message: "Could not save conversation." });
  }
}

async function updateConversation(request, response) {
  try {
    const { id } = request.params;
    const userId = request.body.userId;

    if (!isObjectId(id) || !isObjectId(userId)) {
      return response.status(400).json({ message: "A valid conversation id and userId are required." });
    }

    const messages = cleanMessages(request.body.messages);
    const title = String(request.body.title || createTitle(messages)).trim().slice(0, 120) || "New chat";

    const conversation = await Conversation.findOneAndUpdate(
      { _id: id, user: userId },
      { title, messages },
      { new: true }
    );

    if (!conversation) {
      return response.status(404).json({ message: "Conversation not found." });
    }

    return response.json(conversation);
  } catch (error) {
    return response.status(500).json({ message: "Could not update conversation." });
  }
}

module.exports = { listConversations, saveConversation, updateConversation };
