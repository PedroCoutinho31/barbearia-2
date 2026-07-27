// =====================================================================
// BARBERSHOP TEMPLATE — Configuração de branding e conteúdo estático
// ---------------------------------------------------------------------
// Serviços, barbeiros, horários, bloqueios e agendamentos vivem no
// banco (Lovable Cloud) e são gerenciados pelo painel /admin.
// Este arquivo mantém APENAS o que identifica a marca:
// nome, tagline, logo, hero, galeria, contatos e localização.
// =====================================================================

import heroImg from "@/assets/hero-barbershop.jpg";
import gallery1 from "@/assets/gallery-1.jpg";
import gallery2 from "@/assets/gallery-2.jpg";
import gallery3 from "@/assets/gallery-3.jpg";

export type BarbershopConfig = {
  brand: {
    name: string;
    tagline: string;
    logoEmoji: string;
    heroImage: string;
    heroTitle: string;
    heroSubtitle: string;
  };
  contact: {
    phone: string;
    whatsapp: string;
    instagram: string;
    email: string;
  };
  location: {
    address: string;
    city: string;
    mapEmbedUrl: string;
    mapLinkUrl: string;
  };
  gallery: { src: string; alt: string }[];
};

export const config: BarbershopConfig = {
  brand: {
    name: "Sr Berro Barbearia",
    tagline: "Agende seu corte",
    logoEmoji: "💈",
    heroImage: heroImg,
    heroTitle: "Realize o\nagendamento online",
    heroSubtitle: "",
  },
  contact: {
    phone: "(12) 991375580",
    whatsapp: "5512991375580",
    instagram: "SrBerroBarbearia",
    email: "Srberroexemplo@gmail.com",
  },
  location: {
    address: "Rua Augusta, 1234 — Consolação",
    city: "São Paulo, SP",
    mapEmbedUrl:
      "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3674.353970210821!2d-45.479187499999995!3d-22.9371875!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x94ccf014fa8b11a3%3A0xf44ec1fe0187242!2sSr.%20Berro%20-%20Barbearia!5e0!3m2!1spt-BR!2sbr!4v1785173243533!5m2!1spt-BR!2sbr",
    mapLinkUrl:
      "https://www.google.com/maps/place/Sr.+Berro+-+Barbearia/@-22.9371875,-45.4791875,17z/data=!3m1!4b1!4m6!3m5!1s0x94ccf014fa8b11a3:0xf44ec1fe0187242!8m2!3d-22.9371875!4d-45.4791875!16s%2Fg%2F11c6cnwscx?entry=ttu&g_ep=EgoyMDI2MDcyMi4wIKXMDSoASAFQAw%3D%3D",
  },
  gallery: [
    { src: gallery1, alt: "Corte degradê com máquina" },
    { src: gallery2, alt: "Ferramentas do barbeiro" },
    { src: gallery3, alt: "Cliente satisfeito no espelho" },
    { src: heroImg, alt: "Interior da barbearia" },
  ],
};

export const WEEKDAY_LABELS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
