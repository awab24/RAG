const mongoose = require("mongoose");

async function connectDB() {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error("MONGODB_URI is not set in .env");
  }

  await mongoose.connect(mongoUri, {
    dbName: process.env.MONGODB_DATABASE || "RAG",
  });

  console.log("Connected to MongoDB");
}

module.exports = connectDB;
