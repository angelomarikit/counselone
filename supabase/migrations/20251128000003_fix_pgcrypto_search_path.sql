-- Fix: gen_random_bytes / digest not found when pgcrypto lives in the extensions schema (Supabase default).
-- Symptom: provision_firm / create_firm_invitation fail with "function gen_random_bytes(integer) does not exist".

create schema if not exists extensions;

create extension if not exists pgcrypto with schema extensions;

alter function public.provision_firm(text, text, text, text, char, text)
  set search_path to public, extensions;

alter function public.create_firm_invitation(uuid, text, text, text)
  set search_path to public, extensions;

alter function public.accept_firm_invitation(text)
  set search_path to public, extensions;