const express = require("express");
const multer = require("multer");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = 3001;
const HOST = 'localhost'

// Middleware
app.use(cors());
app.use(express.json());

// Storage config for uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname); // keep original filename
  }
});

const upload = multer({ storage });

// Upload endpoint
// app.post("/upload", upload.single("file"), (req, res) => {
//   if (!req.file) {
//     return res.status(400).send("No file uploaded.");
//   }
//   res.json({
//     message: "File uploaded successfully!",
//     filename: req.file.originalname,
//     url: `http://${HOST}:${PORT}/updates/${req.file.originalname}`
//   });
// });

// Serve uploaded files (Electron will fetch update files from here)
app.use("/updates", express.static(path.join(__dirname, "uploads")));

// Start server
app.listen(PORT, () => {
  console.log(`Update server running at http://${HOST}:${PORT}`);
});
