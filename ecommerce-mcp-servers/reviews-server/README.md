# Reviews & Ratings MCP Server

Review submission, moderation, statistics, and sentiment. **9 tools.**

> Reference implementation: reviews live in an in-memory `Map` and are lost on
> restart. One approved 5-star review on product `1` is seeded. No authentication —
> anything can approve or reject reviews.
> See the [suite README](../README.md#maturity-reference-implementations).

## Moderation flow

New reviews are created with status `pending` and are **not** returned by
`get_product_reviews` until approved:

```
submit_review → pending → moderate_review(approve) → approved  → visible
                        → moderate_review(reject)  → rejected  → hidden
                        → moderate_review(flag)    → (status unchanged, flag recorded)
```

## Tools

### `submit_review`
| Parameter | Type | | Notes |
|---|---|---|---|
| `productId` | string | required | |
| `customerId` | string | required | |
| `rating` | number | required | 1–5 |
| `content` | string | required | |
| `title` | string | optional | |
| `images` | array | optional | Image URLs |

Two caveats in the current implementation: `customerName` is hardcoded to
`"Customer"` rather than looked up, and `verified` is always `false` because
there is no purchase check.

### `get_review`
Fetch a single review by `reviewId`, regardless of status.

### `get_product_reviews`
**Returns approved reviews only.** Requires `productId`. Filter by `rating` and
`verified`; sort with `sortBy` (`recent`, `rating_high`, `rating_low`,
`helpful`); paginate with `limit` / `offset`.

### `get_customer_reviews`
All reviews by a `customerId` at any status, newest first.

### `moderate_review`
Requires `reviewId` and `action` (`approve`, `reject`, `flag`). Optional
`reason` is recorded on the review's `moderationFlags`. Note that `flag` records
a flag but leaves the review's status as-is.

### `mark_review_helpful`
Requires `reviewId` and `helpful` (boolean). Returns updated counts and
`helpfulPercentage`.

> No dedupe: the optional `customerId` is accepted but not recorded, so the same
> customer can vote repeatedly.

### `respond_to_review`
Attach a merchant response. Requires `reviewId` and `response`. A second call
overwrites the previous response.

### `get_review_statistics`
Aggregates approved reviews for a `productId`: `totalReviews`, `averageRating`,
a 1–5 `ratingDistribution`, verified counts, and `recommendationRate` (share of
4- and 5-star reviews).

### `analyze_sentiment`
Sentiment is **derived from the star rating**, not from the review text —
4–5 is positive, 3 is neutral, 1–2 is negative. Returns counts and percentages
per bucket plus an `overallSentiment`. The `timeframe` parameter is accepted and
echoed but does not filter the results.

## Usage

```bash
npm install
node mcpServer.js
```

## License

MIT
