import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/admin";
import { adminResponse } from "@/lib/adminRoute";
import { productChanges, productInput } from "@/lib/productInput";
import { deleteProduct } from "@/lib/productChanges";
import { SearchError } from "@/lib/orderSearch";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      orderBy: {
        createdAt: "asc",
      },

      select: {
        id: true,
        slug: true,
        name: true,
        variety: true,

        tagline: true,
        description: true,
        shortDesc: true,

        pricePerKg: true,
        comparePrice: true,
        stockKg: true,

        isAvailable: true,
        isPreOrder: true,

        preOrderOpens: true,
        preOrderCloses: true,

        harvestStart: true,
        harvestEnd: true,

        sweetness: true,
        crispness: true,
        acidity: true,

        images: true,
        videoUrl: true,

        originStory: true,
        altitudeMeters: true,
        treeAgeYears: true,

        certifications: true,

        seoTitle: true,
        seoDescription: true,

        createdAt: true,
        updatedAt: true,
      },
    });

    // Convert Prisma Decimal values and Dates
    // into JSON-safe values for the browser.
    const safeProducts = products.map(
      (product) => ({
        id: product.id,
        slug: product.slug,
        name: product.name,
        variety: product.variety,

        tagline: product.tagline,
        description: product.description,
        shortDesc: product.shortDesc,

        pricePerKg:
          Number(product.pricePerKg),

        comparePrice:
          product.comparePrice !== null
            ? Number(product.comparePrice)
            : null,

        stockKg:
          Number(product.stockKg),

        isAvailable:
          product.isAvailable,

        isPreOrder:
          product.isPreOrder,

        preOrderOpens:
          product.preOrderOpens
            ? product.preOrderOpens.toISOString()
            : null,

        preOrderCloses:
          product.preOrderCloses
            ? product.preOrderCloses.toISOString()
            : null,

        harvestStart:
          product.harvestStart
            ? product.harvestStart.toISOString()
            : null,

        harvestEnd:
          product.harvestEnd
            ? product.harvestEnd.toISOString()
            : null,

        sweetness:
          product.sweetness,

        crispness:
          product.crispness,

        acidity:
          product.acidity,

        images:
          Array.isArray(product.images)
            ? product.images
            : [],

        videoUrl:
          product.videoUrl,

        originStory:
          product.originStory,

        altitudeMeters:
          product.altitudeMeters,

        treeAgeYears:
          product.treeAgeYears,

        certifications:
          Array.isArray(
            product.certifications
          )
            ? product.certifications
            : [],

        seoTitle:
          product.seoTitle,

        seoDescription:
          product.seoDescription,

        createdAt:
          product.createdAt.toISOString(),

        updatedAt:
          product.updatedAt.toISOString(),
      })
    );

    return NextResponse.json(
      safeProducts,
      {
        status: 200,

        headers: {
          "Cache-Control":
            "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error(
      "[PRODUCTS_API_ERROR]",
      error
    );

    return NextResponse.json(
      {
        success: false,
        error:
          "Failed to fetch products",
      },
      {
        status: 500,
      }
    );
  }
}

// ---------- Admin only ----------

function failure(error: unknown, slug?: string) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      return NextResponse.json(
        { error: `The slug "${slug}" is already used by another product. Choose a different one.`, field: "slug" },
        { status: 409 }
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
  }
  console.error("[PRODUCT_WRITE_ERROR]", error);
  return NextResponse.json({ error: "Could not save the product" }, { status: 500 });
}

function invalid(message?: string) {
  return NextResponse.json({ error: message || "Invalid product details" }, { status: 400 });
}

export async function POST(request: NextRequest) {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  const parsed = productInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);

  try {
    const product = await prisma.product.create({ data: parsed.data as Prisma.ProductUncheckedCreateInput });
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    return failure(error, parsed.data.slug);
  }
}

/** Stock is not changed here: see /api/admin/products/[id]/stock. */
export async function PUT(request: NextRequest) {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string") return invalid("Product id is required");

  const parsed = productChanges.safeParse(body);
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);

  try {
    const product = await prisma.product.update({ where: { id: body.id }, data: parsed.data });
    return NextResponse.json(product);
  } catch (error) {
    return failure(error, parsed.data.slug);
  }
}

export function DELETE(request: NextRequest) {
  return adminResponse(request, "Could not delete the product", async () => {
    const body = await request.json().catch(() => null);
    if (typeof body?.id !== "string") throw new SearchError("Product id is required");
    return deleteProduct(prisma, body.id);
  });
}
