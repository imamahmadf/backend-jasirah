const express = require("express");
const fs = require("fs");
const path = require("path");
const request = require("supertest");
const fileUploader = require("./uploader");

describe("fileUploader", () => {
  const testFolder = `uploader-test-${process.pid}-${Date.now()}`;
  const uploadPath = path.join(__dirname, "../public", testFolder);

  afterAll(() => {
    fs.rmSync(uploadPath, { recursive: true, force: true });
  });

  it("accepts three image fields when configured with maxFiles: 3", async () => {
    const app = express();
    app.post(
      "/upload",
      fileUploader({
        destinationFolder: testFolder,
        fileType: "image",
        maxFiles: 3,
      }).fields([
        { name: "fotoAtas", maxCount: 1 },
        { name: "fotoTengah", maxCount: 1 },
        { name: "fotoBawah", maxCount: 1 },
      ]),
      (req, res) => res.status(200).json({ uploaded: Object.keys(req.files) }),
    );

    const response = await request(app)
      .post("/upload")
      .attach("fotoAtas", Buffer.from("atas"), "atas.jpg")
      .attach("fotoTengah", Buffer.from("tengah"), "tengah.jpg")
      .attach("fotoBawah", Buffer.from("bawah"), "bawah.jpg");

    expect(response.status).toBe(200);
    expect(response.body.uploaded).toEqual([
      "fotoAtas",
      "fotoTengah",
      "fotoBawah",
    ]);
  });
});
