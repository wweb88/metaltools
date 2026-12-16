import type { Metadata } from "next";
import { RotationClient } from "@/components/rotation/RotationClient";

export const metadata: Metadata = {
  title: "Rotación de Mapas y Modos en Vivo - Metaltools",
  description:
    "Consulta en tiempo real la rotación de mapas y modos de Metalstorm, próximas franjas horarias y pools de Ranked.",
};

export default function RotationPage() {
  return (
    <div className="min-h-screen pt-2">
      <RotationClient />
    </div>
  );
}
