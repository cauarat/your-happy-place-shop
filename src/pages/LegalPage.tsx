import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

/**
 * Privacy notice and terms of use, at /privacy and /terms.
 *
 * Written from what the code actually does — which data each screen asks for,
 * where it is sent, what stays in the browser — so it should be revisited
 * whenever that changes. It names no company, tax number or contact address:
 * the shop has not published those yet, and a notice that invents them is
 * worse than one that leaves them out. Add them to OWNER below once they exist.
 */

const OWNER = {
  /** e.g. "Villaoro Comércio de Roupas Ltda., CNPJ 00.000.000/0001-00" */
  legalName: "",
  /** A monitored address for privacy requests. */
  email: "",
};

type Lang = "PT" | "EN" | "ES";
type Section = { h: string; p: string[] };
type Doc = { title: string; updated: string; intro: string; sections: Section[] };

const contact = (lang: Lang) => {
  if (OWNER.email) {
    return { PT: `pelo e-mail ${OWNER.email}`, EN: `by email at ${OWNER.email}`, ES: `por correo a ${OWNER.email}` }[lang];
  }
  return {
    PT: "pelo formulário de sugestões do catálogo, informando o e-mail da sua conta",
    EN: "through the suggestions form in the catalogue, giving your account's email",
    ES: "a través del formulario de sugerencias del catálogo, indicando el correo de tu cuenta",
  }[lang];
};

const privacy = (lang: Lang): Doc => {
  const who = OWNER.legalName || "Villaoro";
  const docs: Record<Lang, Doc> = {
    PT: {
      title: "Política de privacidade",
      updated: "Atualizada em dezembro de 2026",
      intro: `Esta página explica quais dados a ${who} recebe quando você usa o site, para que servem e com quem são compartilhados. Ela segue a Lei Geral de Proteção de Dados (LGPD).`,
      sections: [
        { h: "O que coletamos", p: [
          "Conta: nome, e-mail e senha. A senha é guardada pelo nosso provedor de login de forma criptografada; nós não temos acesso a ela.",
          "Preferências que você escolhe na entrada: estilo, categorias e marcas que gosta.",
          "Pedidos: as peças, os valores, o endereço de entrega e o telefone que você informa no checkout.",
          "Sugestões: a mensagem e o e-mail que você envia pelo formulário de sugestões.",
        ]},
        { h: "Pagamentos", p: [
          "O pagamento é feito na página segura da Stripe. Os dados do seu cartão vão direto para a Stripe e não passam pelos nossos servidores nem ficam guardados conosco.",
        ]},
        { h: "O que fica no seu navegador", p: [
          "Idioma, favoritos, sacola, preferências de som e o progresso da apresentação ficam salvos no armazenamento local do seu navegador, para o site lembrar de você na próxima visita. Não usamos cookies de publicidade nem rastreadores de anúncios.",
          "A busca por voz, quando você toca no microfone, usa o reconhecimento de fala do próprio navegador.",
        ]},
        { h: "Com quem compartilhamos", p: [
          "Só com os serviços que fazem o site funcionar: Supabase (login e banco de dados), Stripe (pagamentos), Cloudflare (imagens dos produtos) e Lovable (hospedagem do site). Não vendemos seus dados.",
        ]},
        { h: "Por que usamos", p: [
          "Para criar e manter sua conta, mostrar o catálogo do seu jeito, processar e entregar pedidos e responder suas mensagens. A base legal é a execução do contrato de compra e o seu consentimento ao criar a conta.",
        ]},
        { h: "Por quanto tempo", p: [
          "Guardamos os dados da conta enquanto ela existir e os dados de pedidos pelo prazo que a lei fiscal exige. Quando você pede a exclusão, apagamos o que não precisamos manter por lei.",
        ]},
        { h: "Seus direitos", p: [
          `Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e retirar o consentimento, ${contact("PT")}. Você também pode limpar a qualquer momento o que fica no navegador, apagando os dados do site nas configurações dele.`,
        ]},
      ],
    },
    EN: {
      title: "Privacy policy",
      updated: "Updated December 2026",
      intro: `This page explains what data ${who} receives when you use the site, what it is for and who it is shared with. It follows Brazil's data protection law (LGPD).`,
      sections: [
        { h: "What we collect", p: [
          "Account: name, email and password. The password is stored encrypted by our sign-in provider; we cannot see it.",
          "Preferences you choose when you join: style, categories and brands you like.",
          "Orders: the pieces, the amounts, and the delivery address and phone number you give at checkout.",
          "Suggestions: the message and email you send through the suggestions form.",
        ]},
        { h: "Payments", p: [
          "Payment happens on Stripe's secure page. Your card details go straight to Stripe and never pass through or stay on our servers.",
        ]},
        { h: "What stays in your browser", p: [
          "Language, favourites, bag, sound settings and tour progress are kept in your browser's local storage so the site remembers you next time. We use no advertising cookies or ad trackers.",
          "Voice search, when you tap the microphone, uses your browser's own speech recognition.",
        ]},
        { h: "Who we share it with", p: [
          "Only the services that run the site: Supabase (sign-in and database), Stripe (payments), Cloudflare (product images) and Lovable (hosting). We do not sell your data.",
        ]},
        { h: "Why we use it", p: [
          "To create and keep your account, show the catalogue your way, process and deliver orders, and answer your messages. The legal basis is performing the purchase contract and the consent you give when you create the account.",
        ]},
        { h: "How long we keep it", p: [
          "Account data for as long as the account exists, and order data for as long as tax law requires. When you ask for deletion, we erase what the law does not require us to keep.",
        ]},
        { h: "Your rights", p: [
          `You can ask to access, correct, export or delete your data, or withdraw consent, ${contact("EN")}. You can also clear what is kept in your browser at any time from its site-data settings.`,
        ]},
      ],
    },
    ES: {
      title: "Política de privacidad",
      updated: "Actualizada en diciembre de 2026",
      intro: `Esta página explica qué datos recibe ${who} cuando usas el sitio, para qué sirven y con quién se comparten. Sigue la ley brasileña de protección de datos (LGPD).`,
      sections: [
        { h: "Qué recopilamos", p: [
          "Cuenta: nombre, correo y contraseña. La contraseña la guarda cifrada nuestro proveedor de inicio de sesión; nosotros no podemos verla.",
          "Preferencias que eliges al entrar: estilo, categorías y marcas que te gustan.",
          "Pedidos: las piezas, los montos, y la dirección de entrega y el teléfono que das en el checkout.",
          "Sugerencias: el mensaje y el correo que envías por el formulario de sugerencias.",
        ]},
        { h: "Pagos", p: [
          "El pago se hace en la página segura de Stripe. Los datos de tu tarjeta van directo a Stripe y no pasan ni se quedan en nuestros servidores.",
        ]},
        { h: "Lo que se queda en tu navegador", p: [
          "Idioma, favoritos, bolsa, ajustes de sonido y el avance del recorrido se guardan en el almacenamiento local de tu navegador para que el sitio te recuerde. No usamos cookies de publicidad ni rastreadores de anuncios.",
          "La búsqueda por voz, cuando tocas el micrófono, usa el reconocimiento de voz de tu propio navegador.",
        ]},
        { h: "Con quién lo compartimos", p: [
          "Solo con los servicios que hacen funcionar el sitio: Supabase (inicio de sesión y base de datos), Stripe (pagos), Cloudflare (imágenes de productos) y Lovable (alojamiento). No vendemos tus datos.",
        ]},
        { h: "Para qué lo usamos", p: [
          "Para crear y mantener tu cuenta, mostrarte el catálogo a tu manera, procesar y entregar pedidos y responder tus mensajes. La base legal es la ejecución del contrato de compra y el consentimiento que das al crear la cuenta.",
        ]},
        { h: "Cuánto tiempo", p: [
          "Los datos de la cuenta mientras exista, y los de pedidos el tiempo que exija la ley fiscal. Cuando pides que los borremos, eliminamos lo que la ley no nos obliga a conservar.",
        ]},
        { h: "Tus derechos", p: [
          `Puedes pedir acceso, corrección, portabilidad o eliminación de tus datos, o retirar tu consentimiento, ${contact("ES")}. También puedes borrar en cualquier momento lo que se guarda en tu navegador desde sus ajustes de datos del sitio.`,
        ]},
      ],
    },
  };
  return docs[lang];
};

const terms = (lang: Lang): Doc => {
  const who = OWNER.legalName || "Villaoro";
  const docs: Record<Lang, Doc> = {
    PT: {
      title: "Termos de uso",
      updated: "Atualizados em dezembro de 2026",
      intro: `Ao criar uma conta ou comprar no site da ${who}, você concorda com estes termos.`,
      sections: [
        { h: "Conta", p: ["Você é responsável por manter sua senha em segredo e pelas compras feitas com a sua conta. Informe dados verdadeiros, principalmente o endereço de entrega."] },
        { h: "Produtos e preços", p: ["As fotos e descrições mostram as peças da forma mais fiel possível; cores podem variar um pouco de tela para tela. Preços e disponibilidade podem mudar sem aviso até o pedido ser pago. Se uma peça paga não estiver disponível, avisamos e devolvemos o valor."] },
        { h: "Pagamento", p: ["O pedido só é confirmado depois que a Stripe aprova o pagamento."] },
        { h: "Entrega, trocas e devoluções", p: ["Você pode desistir de uma compra feita pela internet em até 7 dias depois de receber o produto, como garante o Código de Defesa do Consumidor, e receber o valor de volta. Produtos com defeito seguem os prazos de garantia da lei."] },
        { h: "Uso do site", p: ["Não é permitido copiar o catálogo, tentar acessar áreas restritas ou usar o site para fins ilegais. Podemos suspender contas que façam isso."] },
        { h: "Contato", p: [`Dúvidas sobre estes termos ou sobre um pedido: fale com a gente ${contact("PT")}.`] },
      ],
    },
    EN: {
      title: "Terms of use",
      updated: "Updated December 2026",
      intro: `By creating an account or buying on the ${who} site, you agree to these terms.`,
      sections: [
        { h: "Account", p: ["You are responsible for keeping your password secret and for purchases made with your account. Give accurate details, above all your delivery address."] },
        { h: "Products and prices", p: ["Photos and descriptions show each piece as faithfully as we can; colours may vary slightly between screens. Prices and availability may change without notice until an order is paid. If a paid piece turns out to be unavailable, we tell you and refund you."] },
        { h: "Payment", p: ["An order is confirmed only once Stripe approves the payment."] },
        { h: "Delivery, exchanges and returns", p: ["You may cancel an online purchase within 7 days of receiving it, as Brazil's Consumer Protection Code guarantees, and get your money back. Faulty products are covered by the legal warranty periods."] },
        { h: "Using the site", p: ["You may not copy the catalogue, try to reach restricted areas, or use the site for anything unlawful. We may suspend accounts that do."] },
        { h: "Contact", p: [`Questions about these terms or an order: reach us ${contact("EN")}.`] },
      ],
    },
    ES: {
      title: "Términos de uso",
      updated: "Actualizados en diciembre de 2026",
      intro: `Al crear una cuenta o comprar en el sitio de ${who}, aceptas estos términos.`,
      sections: [
        { h: "Cuenta", p: ["Eres responsable de mantener tu contraseña en secreto y de las compras hechas con tu cuenta. Da datos reales, sobre todo tu dirección de entrega."] },
        { h: "Productos y precios", p: ["Las fotos y descripciones muestran cada pieza lo más fiel posible; los colores pueden variar un poco entre pantallas. Precios y disponibilidad pueden cambiar sin aviso hasta que el pedido esté pagado. Si una pieza pagada no está disponible, te avisamos y te devolvemos el dinero."] },
        { h: "Pago", p: ["El pedido se confirma solo cuando Stripe aprueba el pago."] },
        { h: "Entrega, cambios y devoluciones", p: ["Puedes desistir de una compra en línea hasta 7 días después de recibirla, como garantiza el Código de Defensa del Consumidor de Brasil, y recibir tu dinero de vuelta. Los productos con defecto tienen la garantía que marca la ley."] },
        { h: "Uso del sitio", p: ["No se permite copiar el catálogo, intentar entrar en áreas restringidas ni usar el sitio para fines ilegales. Podemos suspender las cuentas que lo hagan."] },
        { h: "Contacto", p: [`Dudas sobre estos términos o un pedido: escríbenos ${contact("ES")}.`] },
      ],
    },
  };
  return docs[lang];
};

const LegalPage = ({ kind }: { kind: "privacy" | "terms" }) => {
  const { language, t } = useLanguage();
  const lang = (["PT", "EN", "ES"].includes(language) ? language : "EN") as Lang;
  const doc = kind === "privacy" ? privacy(lang) : terms(lang);

  return (
    <main className="min-h-screen bg-white text-black">
      <article className="max-w-2xl mx-auto px-6 py-12 md:py-20">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-500 hover:text-black mb-10 min-h-[44px]">
          <ArrowLeft className="w-4 h-4" />
          Villaoro
        </Link>
        <h1 className="text-[32px] md:text-[40px] font-semibold tracking-tight leading-tight mb-2">{doc.title}</h1>
        <p className="text-sm text-zinc-400 mb-8">{doc.updated}</p>
        <p className="text-[16px] leading-relaxed text-zinc-700 mb-10">{doc.intro}</p>
        {doc.sections.map((s) => (
          <section key={s.h} className="mb-8">
            <h2 className="text-[18px] font-semibold mb-3">{s.h}</h2>
            {s.p.map((para) => (
              <p key={para} className="text-[16px] leading-relaxed text-zinc-700 mb-3">{para}</p>
            ))}
          </section>
        ))}
        <nav className="flex gap-6 text-sm text-zinc-500 pt-6 border-t border-zinc-100">
          <Link to="/privacy" className="hover:text-black min-h-[44px] flex items-center">{t("privacy_link")}</Link>
          <Link to="/terms" className="hover:text-black min-h-[44px] flex items-center">{t("terms_link")}</Link>
        </nav>
      </article>
    </main>
  );
};

export default LegalPage;
