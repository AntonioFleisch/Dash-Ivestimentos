import { expect, it } from "vitest";
import { toCsv } from "@/lib/domain/csv";

it("gera UTF-8 com BOM, datas e decimais pt-BR, preservando nulos e precisão", () => {
  const csv = toCsv(["Data", "Valor", "Quantidade", "Taxas"], [[
    { tipo: "data", valor: "2026-02-01" }, { tipo: "numero", valor: "-12.5" },
    { tipo: "numero", valor: "0.000000000000000001" }, { tipo: "numero", valor: null },
  ]]);
  expect(csv).toBe("\uFEFFData;Valor;Quantidade;Taxas\r\n01/02/2026;-12,5;0,000000000000000001;");
});

it("escapa delimitadores, aspas e quebras de linha", () => {
  expect(toCsv(["Nome"], [["a;b", 'a"b', "a\nb", "a\rb", null].map((valor) => ({ tipo: "texto", valor }))]))
    .toBe('\uFEFFNome\r\n"a;b";"a""b";"a\nb";"a\rb";');
});

it.each(["=SOMA(A1)", "+1", "-1", "@x", "\tx", "\rx"])("neutraliza %j em texto", (valor) => {
  const expected = valor.startsWith("\r") ? "\"'\rx\"" : "'" + valor;
  expect(toCsv(["Texto"], [[{ tipo: "texto", valor }]])).toBe("\uFEFFTexto\r\n" + expected);
});
