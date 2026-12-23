import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/db';
import { ExchangeRate, Currency } from '@/models';
import { verifyApiAuth, hasCompanyAccess, jsonError, jsonSuccess } from '@/lib/auth';
import { recordAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const live = searchParams.get('live');

    // Live exchange rate fetch endpoint to auto-populate form
    if (live === 'true') {
      const from = (searchParams.get('from') || 'USD').toUpperCase();
      const to = (searchParams.get('to') || 'SEK').toUpperCase();

      if (from === to) {
        return jsonSuccess({
          fromCurrency: from,
          toCurrency: to,
          rate: 1,
          source: 'Live Market Rate',
          effectiveDate: new Date().toISOString().split('T')[0],
        });
      }

      try {
        const res = await fetch(`https://open.er-api.com/v6/latest/${from}`, {
          headers: { 'User-Agent': 'STA-MultiCurrency/1.0' },
          next: { revalidate: 1800 },
        });
        if (res.ok) {
          const data = await res.json();
          const targetRate = data.rates?.[to];
          if (targetRate != null) {
            return jsonSuccess({
              fromCurrency: from,
              toCurrency: to,
              rate: Number(targetRate.toFixed(6)),
              source: 'Live Market Rate',
              effectiveDate: new Date().toISOString().split('T')[0],
              lastUpdated: data.time_last_update_utc,
            });
          }
        }
      } catch (err: any) {
        console.error('Failed to fetch live exchange rate:', err);
      }
      return jsonError(`Unable to fetch live rate for ${from} to ${to}`, 502);
    }

    const companyId = searchParams.get('companyId');

    await connectToDatabase();

    const currencies = await Currency.find().sort({ code: 1 });

    let rates: any[] = [];
    if (companyId) {
      if (!hasCompanyAccess(auth, companyId)) {
        return jsonError('Forbidden: No access to requested company', 403);
      }
      rates = await ExchangeRate.find({ companyId }).sort({ effectiveDate: -1, createdAt: -1 });
    } else {
      rates = await ExchangeRate.find().sort({ effectiveDate: -1, createdAt: -1 });
    }

    return jsonSuccess({ currencies, rates });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const body = await req.json();
    const { companyId, fromCurrency, toCurrency, source } = body;
    let { rate, effectiveDate } = body;

    if (!effectiveDate) {
      effectiveDate = new Date().toISOString().split('T')[0];
    }

    if (!companyId || !fromCurrency || !toCurrency) {
      return jsonError('companyId, fromCurrency, and toCurrency are required', 400);
    }

    if (!hasCompanyAccess(auth, companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    // If rate was not provided or 0, attempt auto-fetch
    let calculatedSource = source || 'Manual Entry';
    if (!rate || Number(rate) <= 0) {
      try {
        const liveRes = await fetch(`https://open.er-api.com/v6/latest/${fromCurrency.toUpperCase()}`);
        if (liveRes.ok) {
          const liveData = await liveRes.json();
          const liveVal = liveData.rates?.[toCurrency.toUpperCase()];
          if (liveVal != null) {
            rate = Number(liveVal.toFixed(6));
            calculatedSource = 'Live Market Rate';
          }
        }
      } catch (err) {
        // fallback
      }
    }

    if (!rate || Number(rate) <= 0) {
      return jsonError('A valid conversion rate is required', 400);
    }

    await connectToDatabase();

    const exchangeRate = await ExchangeRate.findOneAndUpdate(
      {
        companyId,
        fromCurrency: fromCurrency.toUpperCase(),
        toCurrency: toCurrency.toUpperCase(),
        effectiveDate,
      },
      {
        rate: Number(rate),
        source: calculatedSource,
        createdBy: auth.userId,
      },
      { upsert: true, new: true }
    );

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId,
      action: 'ADD_EXCHANGE_RATE',
      module: 'EXCHANGE_RATES',
      recordId: exchangeRate._id.toString(),
      newValues: { fromCurrency, toCurrency, rate: Number(rate), effectiveDate, source: calculatedSource },
    });

    return jsonSuccess(exchangeRate, 201);
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = verifyApiAuth(req);
    if (!auth) return jsonError('Unauthorized', 401);

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return jsonError('Rate id is required', 400);

    await connectToDatabase();
    const rate = await ExchangeRate.findById(id);
    if (!rate) return jsonError('Rate not found', 404);

    if (!hasCompanyAccess(auth, rate.companyId)) {
      return jsonError('Forbidden: No access to company', 403);
    }

    await ExchangeRate.findByIdAndDelete(id);

    await recordAuditLog({
      userId: auth.userId,
      userName: auth.email,
      companyId: rate.companyId,
      action: 'DELETE_EXCHANGE_RATE',
      module: 'EXCHANGE_RATES',
      recordId: id,
      oldValues: { fromCurrency: rate.fromCurrency, toCurrency: rate.toCurrency, rate: rate.rate },
    });

    return jsonSuccess({ message: 'Exchange rate deleted successfully' });
  } catch (error: any) {
    return jsonError(error.message, 500);
  }
}
