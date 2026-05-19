const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."],
    },
    passwordHash: {
      type: String,
      required: true,
    },
  },
  {
    collection: process.env.MONGODB_USERS_COLLECTION || "users",
    timestamps: true,
  }
);

module.exports = mongoose.model("User", userSchema);
