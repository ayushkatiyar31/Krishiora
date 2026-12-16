export const paths = {
  top: "",
  services: "/services",
  farmers: "/farmers",
  retailers: "/retailers",
  about: "/about",
} as const;
export type PublicPage = keyof typeof paths;
