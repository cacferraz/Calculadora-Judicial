const ITENS: { titulo: string; texto: string }[] = [
  {
    titulo: "Inadimplemento e perdas e danos (CC, arts. 389, 395 e 404)",
    texto:
      "Não cumprida a obrigação, responde o devedor por perdas e danos, mais juros, atualização monetária e honorários de advogado. Responde também pelos prejuízos a que sua mora der causa. As perdas e danos, nas obrigações de pagamento em dinheiro, são pagas com atualização monetária, juros, custas e honorários, sem prejuízo da pena convencional.",
  },
  {
    titulo: "Atualização monetária — IPCA (CC, art. 389, p. único)",
    texto:
      "Se o índice não tiver sido convencionado nem estiver previsto em lei específica, aplica-se a variação do IPCA, apurado e divulgado pelo IBGE, ou o índice que vier a substituí-lo.",
  },
  {
    titulo: "Juros — taxa legal (CC, art. 406)",
    texto:
      "Quando não convencionados, convencionados sem taxa estipulada ou decorrentes da lei, os juros são fixados pela taxa legal: a Selic, deduzido o índice de atualização monetária do art. 389, p. único. A metodologia é definida pelo CMN e divulgada pelo Banco Central. Se o resultado for negativo, é considerado zero no período de referência.",
  },
  {
    titulo: "Resolução CMN nº 5.171/2024",
    texto:
      "A taxa legal mensal é a Selic do mês anterior menos a variação do IPCA-15 do mês anterior, em juros simples. Se o resultado for negativo, a taxa do mês é zero. O Banco Central divulga a taxa mensalmente.",
  },
  {
    titulo: "Tema 1.368/STJ (REsp 2.199.164, Corte Especial)",
    texto:
      "Os juros de mora do art. 406 do CC, antes da Lei 14.905/2024, correspondem à Selic, aplicada sem cumular com outro índice de correção monetária.",
  },
  {
    titulo: "Marco de 30/08/2024",
    texto:
      "O STJ tem aplicado a Selic até a entrada em vigor da nova redação do art. 406 e, a partir de 30/08/2024, o IPCA como correção monetária mais juros pela taxa legal (Selic menos IPCA).",
  },
  {
    titulo: "Cumprimento de sentença (CPC, art. 523, § 1º)",
    texto:
      "Não efetuado o pagamento voluntário no prazo de 15 dias, o débito é acrescido de multa de 10% e, também, de honorários de advogado de 10%. Havendo pagamento parcial, a multa e os honorários incidem sobre o restante (§ 2º).",
  },
];

const METODO = [
  "Pro rata die: nos meses incompletos (início, fim, marco de 30/08/2024 e início dos juros), o índice mensal é aplicado proporcionalmente aos dias do período (correção de forma composta; juros da taxa legal de forma simples).",
  "Fase Selic (até 29/08/2024): a Selic acumulada no mês incorpora juros e correção; nenhum outro índice é cumulado.",
  "Fase IPCA + taxa legal (a partir de 30/08/2024): o IPCA corrige o capital (incluindo o montante já atualizado pela Selic até 29/08/2024) e os juros simples da taxa legal incidem sobre o capital corrigido, mês a mês.",
  "Se a data de início dos juros for posterior à data-base, o período anterior sofre apenas correção pelo IPCA.",
  "Custas e honorários fixados em valor certo são corrigidos pelo IPCA desde a data-base, sem juros.",
  "Índices ainda não divulgados (ex.: IPCA do mês corrente) não são aplicados; o sistema avisa quando isso ocorre.",
];

export default function Fundamentos() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Fundamentos legais e jurisprudenciais</h2>
        {ITENS.map((i) => (
          <article key={i.titulo} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-semibold text-slate-900">{i.titulo}</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{i.texto}</p>
          </article>
        ))}
      </div>
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Metodologia adotada</h2>
        <ul className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-relaxed text-slate-600 shadow-sm">
          {METODO.map((m) => (
            <li key={m} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
              <span>{m}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          Ferramenta de apoio. Os resultados dependem dos parâmetros informados e do entendimento aplicável ao caso
          concreto (termo inicial, base de cálculo, índices fixados em título). Confira sempre com a decisão
          exequenda e, se necessário, com o contador judicial.
        </p>
      </div>
    </div>
  );
}
