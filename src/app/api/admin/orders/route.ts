import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { DEFAULT_HOTEL_SLUG, prisma } from "@/lib/prisma";

const noCacheHeaders = { "Cache-Control": "no-store" };

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json(
      { error: "Administrator sign-in required." },
      { status: 401, headers: noCacheHeaders }
    );
  }

  try {
    const hotel = await prisma.hotel.findUnique({
      where: { slug: DEFAULT_HOTEL_SLUG },
      select: { id: true },
    });

    if (!hotel) {
      return NextResponse.json(
        { error: "Hotel not found." },
        { status: 404, headers: noCacheHeaders }
      );
    }

    const orders = await prisma.order.findMany({
      where: { hotelId: hotel.id },
      orderBy: [{ createdAt: "desc" }, { number: "desc" }],
      take: 100,
      select: {
        id: true,
        number: true,
        locationType: true,
        locationNumber: true,
        waiterName: true,
        note: true,
        status: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            name: true,
            categoryName: true,
            quantity: true,
            unitPrice: true,
            unitPriceUsd: true,
          },
        },
      },
    });

    return NextResponse.json(
      {
        orders: orders.map((order) => ({
          ...order,
          createdAt: order.createdAt.toISOString(),
          items: order.items.map((item) => ({
            ...item,
            unitPrice: Number(item.unitPrice),
            unitPriceUsd: item.unitPriceUsd === null ? null : Number(item.unitPriceUsd),
          })),
        })),
      },
      { headers: noCacheHeaders }
    );
  } catch (error) {
    console.error("Could not load admin orders:", error);
    return NextResponse.json(
      { error: "Could not load orders." },
      { status: 500, headers: noCacheHeaders }
    );
  }
}


export async function DELETE(request: Request) {
    if (!(await isAdminAuthenticated())) {
          return NextResponse.json(
            { error: "Administrator sign-in required." },
            { status: 401, headers: noCacheHeaders }
                );
    }

  let body: unknown;
    try {
          body = await request.json();
    } catch {
          return NextResponse.json(
            { error: "Invalid request body." },
            { status: 400, headers: noCacheHeaders }
                );
    }

  const id =
        typeof body === "object" &&
        body !== null &&
        !Array.isArray(body) &&
        "id" in body &&
        typeof body.id === "string"
        ? body.id.trim()
          : "";
    if (!id) {
          return NextResponse.json(
            { error: "Order ID is required." },
            { status: 400, headers: noCacheHeaders }
                );
    }

  try {
        const hotel = await prisma.hotel.findUnique({
                where: { slug: DEFAULT_HOTEL_SLUG },
                select: { id: true },
        });

      if (!hotel) {
              return NextResponse.json(
                { error: "Hotel not found." },
                { status: 404, headers: noCacheHeaders }
                      );
      }

      const result = await prisma.order.deleteMany({
              where: { id, hotelId: hotel.id },
      });
        if (result.count === 0) {
                return NextResponse.json(
                  { error: "Order not found." },
                  { status: 404, headers: noCacheHeaders }
                        );
        }

      return NextResponse.json({ ok: true }, { headers: noCacheHeaders });
  } catch (error) {
        console.error("Could not delete admin order:", error);
        return NextResponse.json(
          { error: "Could not delete order." },
          { status: 500, headers: noCacheHeaders }
              );
  }
}
