/// <reference types="astro/client" />

declare namespace App {
  interface SessionUser {
    id: number;
    email: string;
    name: string;
    role: "admin" | "editor";
  }

  interface SessionData {
    user?: SessionUser;
  }

  interface Locals {
    user?: SessionUser;
  }
}
