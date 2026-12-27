import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getStorageConfig } from "@/modules/settings/service";

/* Arquivos no armazenamento compatível com S3 da rede, baixados só por URL assinada. */
async function connect(tenantId: string) {
  const config = await getStorageConfig(tenantId);
  if (!config) throw new Error("Armazenamento não configurado para a rede.");
  const { endpoint, region, bucket, accessKeyId, secretAccessKey } = config;
  const client = new S3Client({
    endpoint,
    region,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  return { client, bucket };
}

export async function putFile(tenantId: string, key: string, body: Buffer, contentType: string) {
  const { client, bucket } = await connect(tenantId);
  await client.send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }),
  );
}

export async function signedDownloadUrl(tenantId: string, key: string, filename: string) {
  const { client, bucket } = await connect(tenantId);
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: `attachment; filename="${filename}"`,
  });
  return getSignedUrl(client, command, { expiresIn: 300 });
}

/* Grava, lê e apaga um arquivo pequeno: é o que o sistema precisa poder fazer. */
export async function checkStorage(tenantId: string) {
  const { client, bucket } = await connect(tenantId);
  const file = { Bucket: bucket, Key: `${tenantId}/teste-de-conexao.txt` };
  const options = { abortSignal: AbortSignal.timeout(15_000) };
  await client.send(new PutObjectCommand({ ...file, Body: "ok" }), options);
  const { Body } = await client.send(new GetObjectCommand(file), options);
  await Body?.transformToString();
  await client.send(new DeleteObjectCommand(file), options);
}
