# İzole ortam (kaynak: source env.sh). Production bilgisi yoktur; adresler .test alanıdır ve
# tarayıcıda yalnız yerel vekile çözülür.
export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_APP_URL=https://studio.nahaber.test SOCIAL_OAUTH_BASE_URL=https://studio.nahaber.test
export NEXT_PUBLIC_FIREBASE_API_KEY=demo-key NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-nahaber.firebaseapp.com
export NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-nahaber NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=demo-nahaber.appspot.com
export NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=0 NEXT_PUBLIC_FIREBASE_APP_ID=1:0:web:0
