"use server";

import { runAction } from "@/lib/run-action";
import { testEmailSettings, testStorageSettings } from "@/modules/settings/checks";
import {
  generatePushKeys,
  saveEmailSettings,
  savePaymentSettings,
  saveStorageSettings,
} from "@/modules/settings/service";

export async function saveEmailAction(input: unknown) {
  return runAction("E-mail salvo.", (actor) => saveEmailSettings(actor, input));
}

export async function saveStorageAction(input: unknown) {
  return runAction("Armazenamento salvo.", (actor) => saveStorageSettings(actor, input));
}

export async function generatePushKeysAction(input: unknown) {
  return runAction("Chaves geradas.", (actor) => generatePushKeys(actor, input));
}

export async function savePaymentAction(input: unknown) {
  return runAction("Segredo salvo.", (actor) => savePaymentSettings(actor, input));
}

export async function testEmailAction() {
  return runAction("E-mail de teste enviado para o seu endereço.", testEmailSettings);
}

export async function testStorageAction() {
  return runAction("Armazenamento funcionando.", testStorageSettings);
}
