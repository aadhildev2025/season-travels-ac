import { Customer, Company } from '@/models';
import { sendEmail } from '@/lib/email';
import { SEASON_TRAVELS_LOGO_BASE64 } from '@/lib/pdf-assets';
import { BIRTHDAY_CARD_IMAGE_BASE64 } from '@/lib/birthday-assets';

const lastCheckCache = new Map<string, number>();
const CHECK_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

function buildLogoAttachment() {
  try {
    const base64Data = SEASON_TRAVELS_LOGO_BASE64.replace(/^data:image\/\w+;base64,/, '');
    return {
      filename: 'seasontravels-logo.png',
      content: Buffer.from(base64Data, 'base64'),
      contentType: 'image/png',
      contentDisposition: 'inline' as const,
      cid: 'seasontravels_logo',
    };
  } catch {
    return null;
  }
}

function buildBirthdayCardAttachment() {
  try {
    const base64Data = BIRTHDAY_CARD_IMAGE_BASE64.replace(/^data:image\/\w+;base64,/, '');
    return {
      filename: 'SeasonTravels-Birthday-Greeting.jpg',
      content: Buffer.from(base64Data, 'base64'),
      contentType: 'image/jpeg',
      contentDisposition: 'inline' as const,
      cid: 'birthday_wish_card',
    };
  } catch {
    return null;
  }
}

export async function sendBirthdayWishEmail(
  to: string,
  customerName = 'Valued Customer',
  branchName = 'Season Travels'
): Promise<{ success: boolean; error?: string }> {
  const logoAttachment = buildLogoAttachment();
  const cardAttachment = buildBirthdayCardAttachment();
  const emailAttachments = [logoAttachment, cardAttachment].filter(
    (att): att is NonNullable<typeof att> => Boolean(att)
  );
  const subject = 'Season Greeting from SeasonTravels';

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 28px 24px; text-align: center;">
        ${logoAttachment ? `<img src="cid:seasontravels_logo" alt="Season Travels" style="max-height: 52px; margin-bottom: 12px;" />` : ''}
        <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700; letter-spacing: 0.3px;">
          Season Greeting from SeasonTravels
        </h1>
      </div>
      <div style="padding: 28px 24px; color: #334155; font-size: 15px; line-height: 1.65;">
        ${cardAttachment ? `<img src="cid:birthday_wish_card" alt="Happy Birthday from Season Travels" style="width: 100%; max-width: 552px; height: auto; display: block; border-radius: 10px; margin: 0 auto 20px auto;" />` : ''}
        <p style="margin: 0 0 14px 0;">Dear <strong>${customerName}</strong>,</p>
        <p style="margin: 0 0 14px 0;">
          Wishing you a very <strong>Happy Birthday</strong>! May your day be filled with joy, good health, and wonderful memories, and may the year ahead bring you exciting journeys.
        </p>
        <p style="margin: 0;">
          Warm regards,<br />
          <strong>${branchName}</strong>
        </p>
      </div>
      <div style="background-color: #f8fafc; padding: 14px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0;">
        WWW.SEASONTRAVELS.COM
      </div>
    </div>
  `;

  return sendEmail({
    to,
    subject,
    html,
    attachments: emailAttachments.length > 0 ? emailAttachments : undefined,
  });
}

export async function checkAndSendBirthdayWishes(companyId?: string, force = false): Promise<void> {
  try {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
    const currentYear = Number(todayStr.slice(0, 4));
    const todayMonthDay = todayStr.slice(5, 10); // MM-DD
    const cacheKey = `${companyId || 'ALL'}_${todayStr}`;

    if (!force) {
      const lastChecked = lastCheckCache.get(cacheKey) || 0;
      if (Date.now() - lastChecked < CHECK_COOLDOWN_MS) {
        return;
      }
    }
    lastCheckCache.set(cacheKey, Date.now());

    const query: any = {
      status: { $ne: 'INACTIVE' },
      dateOfBirth: { $regex: `-${todayMonthDay}$` },
      lastBirthdayWishedYear: { $ne: currentYear },
      email: { $exists: true, $ne: '' },
    };
    if (companyId && companyId !== 'ALL') {
      query.companyId = companyId;
    }

    const dueCustomers = await Customer.find(query).lean();
    if (!dueCustomers.length) return;

    const companyNames = new Map<string, string>();

    for (const cust of dueCustomers) {
      const email = String(cust.email || '').trim();
      if (!email || !email.includes('@') || email.toLowerCase().endsWith('.local')) {
        continue;
      }

      // Atomic claim so concurrent requests never send duplicate birthday wishes
      const claimed = await Customer.findOneAndUpdate(
        { _id: cust._id, lastBirthdayWishedYear: { $ne: currentYear } },
        { $set: { lastBirthdayWishedYear: currentYear } },
        { new: true }
      ).lean();
      if (!claimed) continue;

      let branchName = companyNames.get(cust.companyId);
      if (!branchName) {
        const comp = await Company.findById(cust.companyId).select('name').lean();
        branchName = comp?.name || 'Season Travels';
        companyNames.set(cust.companyId, branchName);
      }

      const customerName = cust.displayName || cust.fullName || cust.firstName || 'Valued Customer';
      const res = await sendBirthdayWishEmail(email, customerName, branchName);

      if (!res.success) {
        console.error(`[BirthdayGreeting] Failed to send to ${email}:`, res.error);
      }
    }
  } catch (err) {
    console.error('[BirthdayGreeting] Error:', err);
  }
}
