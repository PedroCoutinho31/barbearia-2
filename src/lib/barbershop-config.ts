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
    name: "Shelby's Barbearia",
    tagline: "Agende seu corte",
    logoEmoji: "💈",
    heroImage: heroImg,
    heroTitle: "Realize o\nagendamento online",
    heroSubtitle: "",
  },
  contact: {
    phone: "(12) 991375580",
    whatsapp: "5512991375580",
    instagram: "ShelbysBarbearia",
    email: "Shelbysexemplo@gmail.com",
  },
  location: {
    address: "Rua Dr. Monteiro César 260",
    city: "São Paulo, SP",
    mapEmbedUrl:
      "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d459.33706914613464!2d-45.460967701816294!3d-22.92456068795758!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x94ccf179ee346707%3A0x15cbe160d02f379c!2sBarbearia%20Shelbys!5e0!3m2!1spt-BR!2sbr!4v1785523056134!5m2!1spt-BR!2sbr",
    mapLinkUrl:
      "https://www.google.com/maps/place/Barbearia+Shelbys/@-22.9245607,-45.4609677,20z/data=!4m14!1m7!3m6!1s0x94ccf179ee346707:0x15cbe160d02f379c!2sBarbearia+Shelbys!8m2!3d-22.9245576!4d-45.4610019!16s%2Fg%2F11xd4d12b3!3m5!1s0x94ccf179ee346707:0x15cbe160d02f379c!8m2!3d-22.9245576!4d-45.4610019!16s%2Fg%2F11xd4d12b3?entry=ttu&g_ep=EgoyMDI2MDcyOS4wIKXMDSoASAFQAw%3D%3D",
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
