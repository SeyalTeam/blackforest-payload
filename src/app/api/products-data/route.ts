import { NextRequest } from "next/server";
import { getProductsPageData, searchProductsForBranch } from "@/lib/home-data";
import { corsHeaders } from "@/utilities/cors";

export async function GET(request: NextRequest) {
  try {
    const branchId = request.nextUrl.searchParams.get("branchId")?.trim() || undefined;
    const categoryId = request.nextUrl.searchParams.get("categoryId")?.trim() || "";
    const categoryName = request.nextUrl.searchParams.get("categoryName")?.trim() || undefined;
    const search = request.nextUrl.searchParams.get("search")?.trim() || "";

    if (search && !categoryId) {
      const products = await searchProductsForBranch(search, branchId);
      return Response.json(
        {
          branchId: branchId || "",
          search,
          products,
        },
        {
          headers: {
            "Cache-Control": "no-store",
            ...corsHeaders(request),
          },
        },
      );
    }

    if (!categoryId) {
      return Response.json(
        { message: "Category id is required" },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
            ...corsHeaders(request),
          },
        },
      );
    }

    const payload = await getProductsPageData(categoryId, branchId, categoryName);
    return Response.json(payload, {
      headers: {
        "Cache-Control": "no-store",
        ...corsHeaders(request),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load products page data";
    return Response.json(
      { message },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
          ...corsHeaders(request),
        },
      },
    );
  }
}

export async function OPTIONS(request: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}
