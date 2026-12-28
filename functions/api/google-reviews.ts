import { CfPagesFunction, jsonResponse, syncProcessEnv } from './_lib/cf.js';

interface PlaceReview {
  author_name?: string;
  rating?: number;
  relative_time_description?: string;
  text?: string;
}

interface PlaceDetailsResponse {
  status?: string;
  result?: {
    rating?: number;
    user_ratings_total?: number;
    url?: string;
    reviews?: PlaceReview[];
  };
}

interface FindPlaceResponse {
  status?: string;
  candidates?: Array<{ place_id?: string }>;
}

async function resolvePlaceId(apiKey: string, configuredPlaceId?: string): Promise<string | null> {
  const configured = String(configuredPlaceId || '').trim();
  if (configured) return configured;

  const query = encodeURIComponent('Visionary Women Surat');
  const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${query}&inputtype=textquery&fields=place_id&key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  if (!res.ok) return null;

  const data = (await res.json()) as FindPlaceResponse;
  return data.candidates?.[0]?.place_id || null;
}

/**
 * Fetches live rating, total review count, and latest reviews from Google Places API.
 * Edge-cached for 1 hour on Cloudflare so updates on Google appear automatically.
 */
export const onRequest: CfPagesFunction = async (context) => {
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  syncProcessEnv(context.env);

  const apiKey = String(context.env.GOOGLE_PLACES_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse({ live: false }, 200, {
      'Cache-Control': 's-maxage=300',
    });
  }

  try {
    const placeId = await resolvePlaceId(
      apiKey,
      typeof context.env.GOOGLE_PLACE_ID === 'string'
        ? context.env.GOOGLE_PLACE_ID
        : undefined
    );
    if (!placeId) {
      return jsonResponse({ live: false });
    }

    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=rating,user_ratings_total,url,reviews&reviews_sort=newest&key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(detailsUrl);
    if (!upstream.ok) {
      return jsonResponse({ live: false });
    }

    const data = (await upstream.json()) as PlaceDetailsResponse;
    if (data.status !== 'OK' || !data.result) {
      return jsonResponse({ live: false });
    }

    const reviews = (data.result.reviews || [])
      .filter((r) => Boolean(r.author_name && r.text))
      .map((r, idx) => ({
        id: `live-${idx}-${(r.author_name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        author: r.author_name || 'Google Reviewer',
        rating: Number(r.rating || 5),
        timeAgo: r.relative_time_description || 'Recently',
        text: r.text || '',
        category: 'community' as const,
      }));

    return jsonResponse(
      {
        live: true,
        rating: data.result.rating,
        totalReviews: data.result.user_ratings_total,
        googleUrl: data.result.url,
        reviews,
      },
      200,
      {
        'Cache-Control': 's-maxage=3600, stale-while-revalidate=86400',
      }
    );
  } catch (err) {
    console.warn('google-reviews fetch error:', err);
    return jsonResponse({ live: false });
  }
};
