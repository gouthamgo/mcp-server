#!/usr/bin/env node

/**
 * Reviews & Ratings MCP Server
 *
 * Product reviews, ratings, moderation, and sentiment analysis for ecommerce.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

const reviews = new Map();
let nextReviewId = 1;

// Sample review
reviews.set('1', {
  id: '1',
  productId: '1',
  customerId: 'CUST-1000',
  customerName: 'John Doe',
  rating: 5,
  title: 'Excellent quality!',
  content: 'This t-shirt exceeded my expectations. Great fit and very comfortable.',
  verified: true,
  helpful: 15,
  notHelpful: 2,
  status: 'approved',
  sentiment: 'positive',
  moderationFlags: [],
  images: [],
  createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
  updatedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
});
nextReviewId = 2;

const tools = [
  {
    name: "submit_review",
    description: "Submit a new product review",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Product ID" },
        customerId: { type: "string", description: "Customer ID" },
        rating: { type: "number", minimum: 1, maximum: 5, description: "Rating 1-5 stars" },
        title: { type: "string", description: "Review title" },
        content: { type: "string", description: "Review text" },
        images: {
          type: "array",
          items: { type: "string" },
          description: "Review image URLs"
        }
      },
      required: ["productId", "customerId", "rating", "content"]
    }
  },
  {
    name: "get_review",
    description: "Get a specific review by ID",
    inputSchema: {
      type: "object",
      properties: {
        reviewId: { type: "string" }
      },
      required: ["reviewId"]
    }
  },
  {
    name: "get_product_reviews",
    description: "Get all reviews for a product with filtering and sorting",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Product ID" },
        rating: { type: "number", description: "Filter by rating" },
        verified: { type: "boolean", description: "Show only verified purchases" },
        sortBy: {
          type: "string",
          enum: ["recent", "rating_high", "rating_low", "helpful"],
          description: "Sort order"
        },
        limit: { type: "number", description: "Number of reviews to return" },
        offset: { type: "number", description: "Pagination offset" }
      },
      required: ["productId"]
    }
  },
  {
    name: "get_customer_reviews",
    description: "Get all reviews by a customer",
    inputSchema: {
      type: "object",
      properties: {
        customerId: { type: "string" },
        limit: { type: "number" },
        offset: { type: "number" }
      },
      required: ["customerId"]
    }
  },
  {
    name: "moderate_review",
    description: "Approve, reject, or flag a review for moderation",
    inputSchema: {
      type: "object",
      properties: {
        reviewId: { type: "string" },
        action: {
          type: "string",
          enum: ["approve", "reject", "flag"],
          description: "Moderation action"
        },
        reason: { type: "string", description: "Reason for action" }
      },
      required: ["reviewId", "action"]
    }
  },
  {
    name: "mark_review_helpful",
    description: "Mark a review as helpful or not helpful",
    inputSchema: {
      type: "object",
      properties: {
        reviewId: { type: "string" },
        helpful: { type: "boolean", description: "True for helpful, false for not helpful" },
        customerId: { type: "string", description: "Customer marking helpful" }
      },
      required: ["reviewId", "helpful"]
    }
  },
  {
    name: "respond_to_review",
    description: "Add a seller/merchant response to a review",
    inputSchema: {
      type: "object",
      properties: {
        reviewId: { type: "string" },
        response: { type: "string", description: "Response text" }
      },
      required: ["reviewId", "response"]
    }
  },
  {
    name: "get_review_statistics",
    description: "Get review statistics and metrics for a product",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string" }
      },
      required: ["productId"]
    }
  },
  {
    name: "analyze_sentiment",
    description: "Analyze sentiment of reviews for a product",
    inputSchema: {
      type: "object",
      properties: {
        productId: { type: "string" },
        timeframe: {
          type: "string",
          enum: ["week", "month", "quarter", "year"],
          description: "Timeframe for analysis"
        }
      },
      required: ["productId"]
    }
  }
];

async function submitReview(args) {
  const { productId, customerId, rating, title, content, images = [] } = args;

  const id = String(nextReviewId++);
  const now = new Date().toISOString();

  // Simple sentiment analysis based on rating
  let sentiment = 'neutral';
  if (rating >= 4) sentiment = 'positive';
  else if (rating <= 2) sentiment = 'negative';

  const review = {
    id,
    productId,
    customerId,
    customerName: 'Customer', // In production, fetch from customer service
    rating,
    title: title || '',
    content,
    verified: false, // Check if customer purchased product
    helpful: 0,
    notHelpful: 0,
    status: 'pending', // Requires moderation
    sentiment,
    moderationFlags: [],
    images,
    response: null,
    createdAt: now,
    updatedAt: now
  };

  reviews.set(id, review);

  return {
    success: true,
    review,
    message: 'Review submitted and pending moderation'
  };
}

async function getReview(args) {
  const { reviewId } = args;

  const review = reviews.get(reviewId);
  if (!review) throw new Error('Review not found');

  return review;
}

async function getProductReviews(args) {
  const {
    productId,
    rating,
    verified,
    sortBy = 'recent',
    limit = 20,
    offset = 0
  } = args;

  let results = Array.from(reviews.values())
    .filter(r => r.productId === productId && r.status === 'approved');

  // Filter by rating
  if (rating) {
    results = results.filter(r => r.rating === rating);
  }

  // Filter by verified
  if (verified !== undefined) {
    results = results.filter(r => r.verified === verified);
  }

  // Sort
  switch (sortBy) {
    case 'recent':
      results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      break;
    case 'rating_high':
      results.sort((a, b) => b.rating - a.rating);
      break;
    case 'rating_low':
      results.sort((a, b) => a.rating - b.rating);
      break;
    case 'helpful':
      results.sort((a, b) => b.helpful - a.helpful);
      break;
  }

  const total = results.length;

  return {
    reviews: results.slice(offset, offset + limit),
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function getCustomerReviews(args) {
  const { customerId, limit = 20, offset = 0 } = args;

  const results = Array.from(reviews.values())
    .filter(r => r.customerId === customerId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const total = results.length;

  return {
    reviews: results.slice(offset, offset + limit),
    total,
    limit,
    offset,
    hasMore: offset + limit < total
  };
}

async function moderateReview(args) {
  const { reviewId, action, reason } = args;

  const review = reviews.get(reviewId);
  if (!review) throw new Error('Review not found');

  switch (action) {
    case 'approve':
      review.status = 'approved';
      break;
    case 'reject':
      review.status = 'rejected';
      if (reason) {
        review.moderationFlags.push({
          type: 'rejected',
          reason,
          timestamp: new Date().toISOString()
        });
      }
      break;
    case 'flag':
      review.moderationFlags.push({
        type: 'flagged',
        reason: reason || 'Requires manual review',
        timestamp: new Date().toISOString()
      });
      break;
  }

  review.updatedAt = new Date().toISOString();
  reviews.set(reviewId, review);

  return {
    success: true,
    review,
    action
  };
}

async function markReviewHelpful(args) {
  const { reviewId, helpful } = args;

  const review = reviews.get(reviewId);
  if (!review) throw new Error('Review not found');

  if (helpful) {
    review.helpful++;
  } else {
    review.notHelpful++;
  }

  review.updatedAt = new Date().toISOString();
  reviews.set(reviewId, review);

  return {
    success: true,
    helpful: review.helpful,
    notHelpful: review.notHelpful,
    helpfulPercentage: parseFloat(
      ((review.helpful / (review.helpful + review.notHelpful)) * 100).toFixed(2)
    )
  };
}

async function respondToReview(args) {
  const { reviewId, response } = args;

  const review = reviews.get(reviewId);
  if (!review) throw new Error('Review not found');

  review.response = {
    text: response,
    timestamp: new Date().toISOString()
  };

  review.updatedAt = new Date().toISOString();
  reviews.set(reviewId, review);

  return {
    success: true,
    review
  };
}

async function getReviewStatistics(args) {
  const { productId } = args;

  const productReviews = Array.from(reviews.values())
    .filter(r => r.productId === productId && r.status === 'approved');

  const totalReviews = productReviews.length;
  const averageRating = totalReviews > 0
    ? productReviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
    : 0;

  const ratingDistribution = {
    5: productReviews.filter(r => r.rating === 5).length,
    4: productReviews.filter(r => r.rating === 4).length,
    3: productReviews.filter(r => r.rating === 3).length,
    2: productReviews.filter(r => r.rating === 2).length,
    1: productReviews.filter(r => r.rating === 1).length
  };

  const verifiedReviews = productReviews.filter(r => r.verified).length;

  return {
    productId,
    totalReviews,
    averageRating: parseFloat(averageRating.toFixed(2)),
    ratingDistribution,
    verifiedReviews,
    verifiedPercentage: totalReviews > 0
      ? parseFloat(((verifiedReviews / totalReviews) * 100).toFixed(2))
      : 0,
    recommendationRate: totalReviews > 0
      ? parseFloat(((ratingDistribution[4] + ratingDistribution[5]) / totalReviews * 100).toFixed(2))
      : 0
  };
}

async function analyzeSentiment(args) {
  const { productId, timeframe = 'month' } = args;

  const productReviews = Array.from(reviews.values())
    .filter(r => r.productId === productId && r.status === 'approved');

  const sentimentCounts = {
    positive: productReviews.filter(r => r.sentiment === 'positive').length,
    neutral: productReviews.filter(r => r.sentiment === 'neutral').length,
    negative: productReviews.filter(r => r.sentiment === 'negative').length
  };

  const total = productReviews.length;

  return {
    productId,
    timeframe,
    totalReviews: total,
    sentiment: {
      positive: {
        count: sentimentCounts.positive,
        percentage: total > 0 ? parseFloat(((sentimentCounts.positive / total) * 100).toFixed(2)) : 0
      },
      neutral: {
        count: sentimentCounts.neutral,
        percentage: total > 0 ? parseFloat(((sentimentCounts.neutral / total) * 100).toFixed(2)) : 0
      },
      negative: {
        count: sentimentCounts.negative,
        percentage: total > 0 ? parseFloat(((sentimentCounts.negative / total) * 100).toFixed(2)) : 0
      }
    },
    overallSentiment: sentimentCounts.positive > sentimentCounts.negative ? 'positive' :
                      sentimentCounts.negative > sentimentCounts.positive ? 'negative' : 'neutral'
  };
}

const server = new Server(
  { name: "reviews-server", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result;
    switch (name) {
      case "submit_review": result = await submitReview(args); break;
      case "get_review": result = await getReview(args); break;
      case "get_product_reviews": result = await getProductReviews(args); break;
      case "get_customer_reviews": result = await getCustomerReviews(args); break;
      case "moderate_review": result = await moderateReview(args); break;
      case "mark_review_helpful": result = await markReviewHelpful(args); break;
      case "respond_to_review": result = await respondToReview(args); break;
      case "get_review_statistics": result = await getReviewStatistics(args); break;
      case "analyze_sentiment": result = await analyzeSentiment(args); break;
      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }

    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (error) {
    throw new McpError(ErrorCode.InternalError, `Tool execution failed: ${error.message}`);
  }
});

async function run() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Reviews & Ratings MCP Server running");
}

run().catch(console.error);
