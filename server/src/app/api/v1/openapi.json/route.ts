import { NextResponse } from "next/server";
import spec from "@/openapi.json";
export function GET() { return NextResponse.json(spec); }
