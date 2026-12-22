import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { allow, clientIp } from "@/lib/rateLimit";
import { TourSlot } from "@prisma/client";
import { z } from "zod";
import { TOUR_MAX_GUESTS, TOUR_PRICE_PER_GUEST } from "@/lib/tour";

const bookingSchema = z.object({
  guestName: z.string().min(2, "Name is required"),
  guestEmail: z.string().email("Invalid email address"),
  guestPhone: z.string().min(10, "Valid phone number is required"),
  visitDate: z.string().transform((str) => new Date(str)),
  guestsCount: z.number().int().min(1, "At least 1 guest is required").max(TOUR_MAX_GUESTS, `We can host up to ${TOUR_MAX_GUESTS} guests`),
  tourSlot: z.nativeEnum(TourSlot).default(TourSlot.MORNING_9AM),
  specialNotes: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  if (!(await allow(`booking:${clientIp(request)}`, 5, 10 * 60))) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const validatedData = bookingSchema.parse(body);

    // Collision-resistant booking reference generator
    let bookingNumber = "";
    let isUnique = false;

    while (!isUnique) {
      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      bookingNumber = `CHP-TOUR-${randomSuffix}`;

      // @ts-ignore
      const bookingModel = prisma.tourBooking || prisma.tour_bookings || prisma.ecoTourismBooking;

      const existing = await bookingModel.findFirst({
        where: { bookingNumber },
      });

      if (!existing) {
        isUnique = true;
      }
    }

    // @ts-ignore
    const bookingModel = prisma.tourBooking || prisma.tour_bookings || prisma.ecoTourismBooking;

    const calculatedAmount = validatedData.guestsCount * TOUR_PRICE_PER_GUEST;

    const newBooking = await bookingModel.create({
      data: {
        bookingNumber,
        guestName: validatedData.guestName,
        guestEmail: validatedData.guestEmail,
        guestPhone: validatedData.guestPhone,
        tourDate: validatedData.visitDate,
        guestCount: validatedData.guestsCount,
        tourSlot: validatedData.tourSlot,
        amount: calculatedAmount,
        specialRequests: validatedData.specialNotes || null, // Mapped to specialRequests for Prisma schema
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Eco-tourism booking created successfully",
        bookingNumber: newBooking.bookingNumber,
        booking: newBooking,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.errors[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }
    console.error("Booking API Error:", error);
    return NextResponse.json(
      { error: "Failed to process booking reservation. Please try again." },
      { status: 500 }
    );
  }
}
