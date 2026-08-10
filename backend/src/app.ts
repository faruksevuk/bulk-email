import express from "express";
import cors from "cors";
import contactsRouter from "./contacts/contact.routes";
import { errorHandler } from "./common/errorHandler";
import smtpRouter from "./smtp/smtp.routes";
import auditRouter from "./audit/audit.routes";
import mailSettingsRouter from "./mail-settings/mail-settings.routes";
import unsubscribeRouter from "./unsubscribe/unsubscribe.routes";
import mailGroupRouter from "./mail-groups/mail-group.routes";

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use("/contacts", contactsRouter);
app.use("/smtp-credentials", smtpRouter);
app.use("/audit-logs", auditRouter);
app.use("/mail-settings", mailSettingsRouter);
app.use("/unsubscribe", unsubscribeRouter);
app.use("/mail-groups", mailGroupRouter);

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
});


app.use(errorHandler);

export default app;
