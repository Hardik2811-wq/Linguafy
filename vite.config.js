export default {
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/**',
        '**/*.{sqlite,sqlite-*,sql,jsonl,csv,zip,py,md,log,sha256}', '**/grammarLabData.json',
        '**/{Linguafy_R*,native,release,check*,allocation,audit_work,raw,reviewer,practice,mini,lower,advanced,p[1-6],R19,R24,.r29-tools}/**']
    }
  }
};
