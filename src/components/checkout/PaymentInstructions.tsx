/**
 * MIRIZ C1.3.1 · Piezas de instrucciones de pago, compartidas por el checkout y «Mis pedidos».
 * Todo se arma con datos que ya existen (método, total y número de pedido): no se guarda ni se lee nada nuevo.
 */
import React from 'react';
import { CreditCard, Smartphone } from 'lucide-react';
import { DEMO_BANK_DETAILS, formatSoles } from '../../config/commerce';
import type { PaymentMethodId } from '../../types/index';
import { CopyButton } from './DemoFields';

export const WALLET_ACCENT: Record<string, string> = { yape: '#742284', plin: '#0E9AA7' };
export const WALLET_NAME: Record<string, string> = { yape: 'Yape', plin: 'Plin' };

export const Steps: React.FC<{ steps: React.ReactNode[] }> = ({ steps }) => (
  <ol className="space-y-1.5">
    {steps.map((s, i) => (
      <li key={i} className="flex gap-2 text-xs text-gray-700 leading-relaxed">
        <span className="w-5 h-5 rounded-full bg-[#102B50] text-white text-[10px] font-semibold flex items-center justify-center flex-shrink-0">{i + 1}</span>
        <span className="min-w-0">{s}</span>
      </li>
    ))}
  </ol>
);

/** Ficha de transferencia: cuentas inutilizables (ceros), un solo distintivo «Datos de demostración» y «Copiar». */
export const BankDetails: React.FC<{ totalCents: number; code?: string }> = ({ totalCents, code }) => {
  const rows: [string, string, boolean?][] = [
    ['Banco', DEMO_BANK_DETAILS.bank],
    ['Titular', DEMO_BANK_DETAILS.holder],
    ['RUC', DEMO_BANK_DETAILS.ruc, true],
    ['Tipo de cuenta', DEMO_BANK_DETAILS.accountType],
    ['N.º de cuenta', DEMO_BANK_DETAILS.account, true],
    ['CCI', DEMO_BANK_DETAILS.cci, true],
    ['Importe', formatSoles(totalCents), true],
    ['Referencia', code || 'Se genera al confirmar tu pedido', Boolean(code)]
  ];
  return (
    <div className="rounded-xl border border-[#E9E9EC] bg-[#FAF8F5] p-2.5 sm:p-3 space-y-2" data-testid="bank-details">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#102B50]">Datos para transferir</span>
        <span className="text-[10px] font-medium text-gray-500 bg-white border border-[#E9E9EC] rounded px-1.5 py-0.5 whitespace-nowrap" data-testid="bank-demo-badge">Datos de demostración</span>
      </div>
      <dl className="divide-y divide-[#E9E9EC]">
        {rows.map(([k, v, mono]) => {
          const copyable = k !== 'Referencia' || Boolean(code);
          return (
            <div key={k} className="flex items-center justify-between gap-2 py-1.5">
              <div className="min-w-0">
                <dt className="text-[10px] uppercase tracking-wider text-gray-500">{k}</dt>
                <dd className={`text-xs text-[#102B50] ${mono ? 'font-mono' : ''} ${k === 'Importe' ? 'font-bold' : ''}`}>{v}</dd>
              </div>
              {copyable && <CopyButton text={v} label={k} />}
            </div>
          );
        })}
      </dl>
    </div>
  );
};

export const TransferSteps: React.FC<{ totalCents: number; code?: string }> = ({ totalCents, code }) => (
  <Steps
    steps={[
      code ? 'Ingresa a tu banca por internet.' : 'Confirma tu pedido para recibir tu número de pedido.',
      <>Transfiere <b className="font-mono">{formatSoles(totalCents)}</b> a la cuenta indicada.</>,
      code ? <>Escribe <b className="font-mono">{code}</b> como referencia.</> : 'Usa tu número de pedido como referencia.',
      'Informa tu número de operación (demostración: no se verifica ningún pago real).'
    ]}
  />
);

/** Instrucciones para «Mis pedidos» (solo pedidos «pendiente» históricos). */
export const OrderPaymentInstructions: React.FC<{ method: PaymentMethodId; totalCents: number; code: string }> = ({ method, totalCents, code }) => {
  if (method === 'yape' || method === 'plin') {
    return (
      <div className="flex gap-3 items-start text-xs text-gray-700 leading-relaxed">
        <Smartphone className="w-5 h-5 text-[#102B50] flex-shrink-0" />
        <span>Ingresaste los datos de {WALLET_NAME[method]} al comprar. No necesitas hacer nada más: es un pago de demostración y no se realizó ningún cobro real.</span>
      </div>
    );
  }
  if (method === 'transferencia') {
    return (
      <div className="space-y-3">
        <BankDetails totalCents={totalCents} code={code} />
        <TransferSteps totalCents={totalCents} code={code} />
      </div>
    );
  }
  return (
    <div className="flex gap-3 items-start text-xs text-gray-700 leading-relaxed">
      <CreditCard className="w-5 h-5 text-[#102B50] flex-shrink-0" />
      <span>Ingresaste los datos de tu tarjeta al comprar. No necesitas hacer nada más: es un pago de demostración y no se realizó ningún cobro real.</span>
    </div>
  );
};
