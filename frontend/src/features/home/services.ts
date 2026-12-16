import {
  Sprout,
  MessagesSquare,
  Handshake,
  ChartNoAxesCombined,
  BookOpenCheck,
  Store,
  Wallet,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { HomeContent } from "./content";
type Topic = keyof HomeContent["filters"];
type Service = keyof HomeContent["modules"];
export const services: [Service, Exclude<Topic, "all">, LucideIcon][] = [
  ["saathi", "care", MessagesSquare],
  ["bazaar", "trade", Store],
  ["profit", "manage", Wallet],
  ["twin", "plan", Sprout],
  ["demand", "plan", ChartNoAxesCombined],
  ["connect", "trade", Handshake],
  ["rescue", "trade", Truck],
  ["shield", "manage", ShieldCheck],
  ["brain", "care", BookOpenCheck],
];
