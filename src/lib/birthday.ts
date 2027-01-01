import { Customer } from '@/models';
import { sendEmail } from '@/lib/email';
import { BIRTHDAY_CARD_IMAGE_BASE64 } from '@/lib/birthday-assets';

const lastCheckCache = new Map<string, number>();
const CHECK_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes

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
  firstName = 'Valued Customer'
): Promise<{ success: boolean; error?: string }> {
  const cleanFirstName = String(firstName || '').trim() || 'Valued Customer';
  const cardAttachment = buildBirthdayCardAttachment();
  const emailAttachments = cardAttachment ? [cardAttachment] : [];
  const subject = `Season Greeting to ${cleanFirstName}`;

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 24px; text-align: center;">
        <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 700; letter-spacing: 0.3px;">
          Season Greeting to ${cleanFirstName}
        </h1>
      </div>
      ${cardAttachment ? `<div style="padding: 16px; background-color: #ffffff; text-align: center;"><img src="cid:birthday_wish_card" alt="Happy Birthday from Season Travels" style="width: 100%; max-width: 568px; height: auto; display: block; border-radius: 10px; margin: 0 auto;" /></div>` : ''}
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

      const firstName =
        String(cust.firstName || '').trim() ||
        String(cust.displayName || cust.fullName || '').trim().split(/\s+/)[0] ||
        'Valued Customer';
      const res = await sendBirthdayWishEmail(email, firstName);

      if (!res.success) {
        console.error(`[BirthdayGreeting] Failed to send to ${email}:`, res.error);
      }
    }
  } catch (err) {
    console.error('[BirthdayGreeting] Error:', err);
  }
}
