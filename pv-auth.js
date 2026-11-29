import{initializeApp}from"https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,signOut,onAuthStateChanged,updateProfile}from"https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";
import{getFirestore,doc,getDoc,setDoc,updateDoc,serverTimestamp}from"https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js";

const app=initializeApp({apiKey:"AIzaSyDHcp44KXR6Gax_Vf3fwdinWBgJB4l_92Y",authDomain:"clue-rush-a7bbe.firebaseapp.com",projectId:"clue-rush-a7bbe",storageBucket:"clue-rush-a7bbe.firebasestorage.app",messagingSenderId:"439710542707",appId:"1:439710542707:web:b55e0a8f2c309b86e8b306"});
export const auth=getAuth(app);
export const db=getFirestore(app);

const EMAIL_DOMAIN="playverse.user";
const AVATAR_SVG="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 128 128\" width=\"128\" height=\"128\"><defs><linearGradient id=\"bg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#8b7dff\"/><stop offset=\"1\" stop-color=\"#4a3bd6\"/></linearGradient><clipPath id=\"c\"><circle cx=\"64\" cy=\"64\" r=\"64\"/></clipPath></defs><circle cx=\"64\" cy=\"64\" r=\"64\" fill=\"url(#bg)\"/><g clip-path=\"url(#c)\" fill=\"#ece9ff\"><circle cx=\"64\" cy=\"48\" r=\"22\"/><ellipse cx=\"64\" cy=\"118\" rx=\"40\" ry=\"32\"/></g></svg>";

export const AVATARS={
  default:{name:"Default",src:"data:image/svg+xml;utf8,"+encodeURIComponent(AVATAR_SVG)}
};
export const avatarSrc=id=>(AVATARS[id]||AVATARS.default).src;

export const usernameError=u=>/^[A-Za-z0-9_]{4,16}$/.test(u||"")?"":"Username must be 4 to 16 characters: letters, numbers and underscore only.";
export const passwordError=p=>(p||"").length>=8?"":"Password must be at least 8 characters.";
export const displayError=n=>{n=(n||"").trim();return n.length>=1&&n.length<=24?"":"Display name must be 1 to 24 characters."};

const emailFor=u=>u.toLowerCase()+"@"+EMAIL_DOMAIN;
const nameFromEmail=e=>String(e||"").split("@")[0];

const MESSAGES={
  "auth/email-already-in-use":"That username is already taken.",
  "auth/invalid-credential":"Wrong username or password.",
  "auth/user-not-found":"Wrong username or password.",
  "auth/wrong-password":"Wrong username or password.",
  "auth/invalid-email":"That username is not valid.",
  "auth/weak-password":"Password must be at least 8 characters.",
  "auth/network-request-failed":"Network problem. Check your connection and try again.",
  "auth/too-many-requests":"Too many attempts. Wait a moment and try again.",
  "auth/operation-not-allowed":"Sign-in with a password is not turned on yet.",
  "permission-denied":"Could not save your profile. Please try again."
};
const friendly=e=>new Error(MESSAGES[e&&e.code]||(e&&e.userMessage)||"Something went wrong. Please try again.");

let busy=false;
const listeners=[];

async function load(u){
  if(!u||u.isAnonymous)return null;
  let data=null;
  try{const s=await getDoc(doc(db,"users",u.uid));if(s.exists())data=s.data()}catch(e){}
  const username=(data&&data.username)||nameFromEmail(u.email);
  const created=data&&data.createdAt&&data.createdAt.toDate?data.createdAt.toDate():null;
  return{
    uid:u.uid,
    username,
    displayName:(data&&data.displayName)||u.displayName||username,
    avatar:(data&&data.avatar)||"default",
    createdAt:created||(u.metadata&&u.metadata.creationTime?new Date(u.metadata.creationTime):null),
    user:u
  };
}

async function emit(){
  const p=await load(auth.currentUser);
  listeners.forEach(f=>{try{f(p)}catch(e){}});
}

onAuthStateChanged(auth,()=>{if(!busy)emit()});

export function watch(cb){
  listeners.push(cb);
  auth.authStateReady().then(()=>load(auth.currentUser)).then(p=>{if(!busy)cb(p)});
}

export async function signUp(username,password,displayName){
  const ue=usernameError(username)||passwordError(password)||displayError(displayName);
  if(ue)throw new Error(ue);
  const name=displayName.trim();
  busy=true;
  try{
    let cred;
    try{cred=await createUserWithEmailAndPassword(auth,emailFor(username),password)}
    catch(e){throw friendly(e)}
    try{
      await setDoc(doc(db,"users",cred.user.uid),{username,displayName:name,avatar:"default",createdAt:serverTimestamp()});
      await updateProfile(cred.user,{displayName:name});
    }catch(e){
      try{await cred.user.delete()}catch(x){}
      throw friendly(e);
    }
  }finally{busy=false}
  await emit();
}

export async function logIn(username,password){
  const ue=usernameError(username);
  if(ue)throw new Error("Wrong username or password.");
  try{await signInWithEmailAndPassword(auth,emailFor(username),password)}
  catch(e){throw friendly(e)}
}

export async function logOut(){
  try{await signOut(auth)}catch(e){}
}

export async function updateMyProfile({displayName,avatar}){
  const u=auth.currentUser;
  if(!u)throw new Error("You are signed out.");
  const patch={};
  if(displayName!==undefined){
    const de=displayError(displayName);
    if(de)throw new Error(de);
    patch.displayName=displayName.trim();
  }
  if(avatar!==undefined){
    if(!AVATARS[avatar])throw new Error("That picture is not available.");
    patch.avatar=avatar;
  }
  if(!Object.keys(patch).length)return;
  try{
    await updateDoc(doc(db,"users",u.uid),patch);
    if(patch.displayName)await updateProfile(u,{displayName:patch.displayName});
  }catch(e){throw friendly(e)}
  await emit();
}
