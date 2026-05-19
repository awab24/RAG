const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const userRoutes = require("./routers/userRoutes");
const conversationRoutes = require("./routers/conversationRoutes");

dotenv.config({ path: "../.env" });
dotenv.config();

const app = express();
const port = process.env.BACKEND_PORT || 5000;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || ["http://localhost:3000", "http://localhost:3001"],
  })
);
app.use(express.json());

app.get("/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);

connectDB()
  .then(() => {
    app.listen(port, () => {
      console.log(`Backend API running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Backend failed to start:", error.message);
    process.exit(1);
  });
