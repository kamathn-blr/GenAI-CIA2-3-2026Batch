create policy profiles_service_all on public.profiles for all to service_role using (true) with check (true);
create policy papers_service_all on public.research_papers for all to service_role using (true) with check (true);
create policy chunks_service_all on public.document_chunks for all to service_role using (true) with check (true);
create policy jobs_service_all on public.processing_jobs for all to service_role using (true) with check (true);
