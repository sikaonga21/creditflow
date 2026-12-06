// Runs CreditFlow on a server or PC: `npm start` (one process serves the site and the API).
import { adminConfigured } from './auth.ts';
import { app } from './app.ts';
import { getWorkbook, workbookSource } from './workbook.ts';

const port = Number(process.env.PORT ?? 3010);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => {
  console.log(`CreditFlow on http://${host}:${port}  (workbook: ${workbookSource()})`);
  if (!adminConfigured()) console.warn('Admin sign-in disabled: set ADMIN_USERNAME, ADMIN_PASSWORD and SESSION_SECRET in .env');
  getWorkbook().catch((e: Error) => console.error(`[workbook] ${e.message}`));
});
