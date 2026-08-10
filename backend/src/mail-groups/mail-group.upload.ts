import { randomUUID } from "node:crypto";
import multer from "multer";
import {
  cleanupStagedPaths,
  getMailGroupStagingRoot,
  MAX_MAIL_GROUP_FILES,
  MAX_MAIL_GROUP_FILE_SIZE,
} from "./mail-group.storage";

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    void getMailGroupStagingRoot().then(
      (directory) => callback(null, directory),
      (error) => callback(error as Error, "")
    );
  },
  filename: (_req, _file, callback) => callback(null, randomUUID()),
});

export const mailGroupUpload = multer({
  storage,
  limits: {
    fileSize: MAX_MAIL_GROUP_FILE_SIZE,
    files: MAX_MAIL_GROUP_FILES,
    fields: 1,
    fieldSize: 100 * 1024,
    parts: MAX_MAIL_GROUP_FILES + 1,
    headerPairs: 100,
  },
}).array("attachments", MAX_MAIL_GROUP_FILES);

export function getUploadedFiles(req: Express.Request) {
  return Array.isArray(req.files) ? req.files : [];
}

export async function cleanupUploadedFiles(files: Express.Multer.File[]) {
  await cleanupStagedPaths(files.map((file) => file.path));
}
