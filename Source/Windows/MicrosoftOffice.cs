// SPDX-License-Identifier: MIT
// Uses the Microsoft Office already on this computer, hidden and with macros off, for exact pages and PDF to Word.
using System;using System.IO;using System.Linq;using System.Reflection;using System.Threading;using System.Threading.Tasks;using System.Diagnostics;using System.Runtime.InteropServices;using System.Windows.Automation;
internal static class MicrosoftOffice {
 static readonly string[] Words={".docx",".doc",".rtf",".odt"},Slides={".pptx",".ppt",".odp"},Sheets={".xlsx",".xls",".ods"};
 static string AppFor(string extension){extension=extension.ToLowerInvariant();return Words.Contains(extension)?"Word":Slides.Contains(extension)?"PowerPoint":Sheets.Contains(extension)?"Excel":null;}
 static bool Installed(string app){try{return app!=null&&Type.GetTypeFromProgID(app+".Application",false)!=null;}catch{return false;}}
 internal static bool Handles(string extension){return Installed(AppFor(extension));}
 internal static bool Word{get{return Installed("Word");}}
 internal static string Describe(){var found=new[]{"Word","PowerPoint","Excel"}.Where(Installed).ToArray();return found.Length==0?null:string.Join(", ",found);}
 static object Get(object o,string name,params object[] args){return o.GetType().InvokeMember(name,BindingFlags.GetProperty,null,o,args);}
 static void Set(object o,string name,object value){o.GetType().InvokeMember(name,BindingFlags.SetProperty,null,o,new[]{value});}
 static object Call(object o,string name,params object[] args){try{return o.GetType().InvokeMember(name,BindingFlags.InvokeMethod,null,o,args);}catch(TargetInvocationException e){throw e.InnerException??e;}}
 static int[] Running(string process){return Process.GetProcessesByName(process).Select(p=>{using(p)return p.Id;}).ToArray();}

 internal static Task<byte[]> ToPdf(string source,string work,CancellationToken cancel){
  string app=AppFor(Path.GetExtension(source)),input=Copy(source,work),pdf=Path.Combine(work,"document.pdf");
  if(new[]{".docx",".pptx",".xlsx"}.Contains(Path.GetExtension(input)))OfficeRenderer.StripExternalResources(input);
  return Run(app,pdf,cancel,office=>{
   // A wrong password makes a protected file fail at once. Without one, Office waits for an answer nobody can see.
   if(app=="Word"){var doc=Call(Get(office,"Documents"),"Open",input,false,true,false,"-");Call(doc,"ExportAsFixedFormat",pdf,17);Call(doc,"Close",false);}
   else if(app=="Excel"){var book=Call(Get(office,"Workbooks"),"Open",input,0,true,Type.Missing,"-");Call(book,"ExportAsFixedFormat",0,pdf);Call(book,"Close",false);}
   else{var deck=Call(Get(office,"Presentations"),"Open",input+"::-::",-1,0,0);Call(deck,"SaveAs",pdf,32,0);Call(deck,"Close");}
  });
 }
 internal static Task<byte[]> PdfToWord(string source,string work,CancellationToken cancel){
  string result=Path.Combine(work,"converted.docx");
  return Run("Word",result,cancel,word=>{var doc=Call(Get(word,"Documents"),"Open",source,false,true,false);Call(doc,"SaveAs2",result,16);Call(doc,"Close",false);});
 }
 // Before converting a PDF, Word's helper shows a notice ("Word will now convert your PDF...") even when Word is hidden
 // with alerts off, and waits. Library has already said the same, so OK is pressed for the helper started here and no other.
 static void AcceptNotice(int[] before){
  foreach(int id in Running("PDFREFLOW").Except(before))try{
   foreach(AutomationElement window in AutomationElement.RootElement.FindAll(TreeScope.Children,new PropertyCondition(AutomationElement.ProcessIdProperty,id))){
    var ticks=window.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.CheckBox));if(ticks.Count!=1)continue;
    var buttons=TreeWalker.ControlViewWalker.GetParent(ticks[0]).FindAll(TreeScope.Children,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button));
    if(buttons.Count==2)((InvokePattern)buttons[0].GetCurrentPattern(InvokePattern.Pattern)).Invoke();
   }
  }catch(Exception e){if(!(e is ElementNotAvailableException||e is InvalidOperationException||e is COMException))throw;}
 }
 static void Close(string process,int[] ids){foreach(int id in ids)try{using(var left=Process.GetProcessById(id))if(left.ProcessName.Equals(process,StringComparison.OrdinalIgnoreCase))left.Kill();}catch{}}
 static string Copy(string source,string work){var file=new FileInfo(source);if(!file.Exists||file.Length>80000000)throw new InvalidOperationException("Choose an available document under 80 MB.");Directory.CreateDirectory(work);string input=Path.Combine(work,"document"+file.Extension.ToLowerInvariant());using(var from=new FileStream(source,FileMode.Open,FileAccess.Read,FileShare.ReadWrite))using(var to=File.Create(input))from.CopyTo(to);return input;}

 static async Task<byte[]> Run(string app,string result,CancellationToken cancel,Action<object> job){
  string process=app=="Word"?"WINWORD":app=="Excel"?"EXCEL":"POWERPNT";int[] before=Running(process),helpers=Running("PDFREFLOW");
  // PowerPoint keeps to one copy of itself, so an open one belongs to the person using it and is left open.
  bool shared=app=="PowerPoint"&&before.Length>0;int[] started={};Exception failure=null;var done=new TaskCompletionSource<bool>();
  var thread=new Thread(()=>{object office=null;try{
    office=Activator.CreateInstance(Type.GetTypeFromProgID(app+".Application",true));started=shared?new int[0]:Running(process).Except(before).ToArray();
    if(!shared){if(app=="Word"){Set(office,"Visible",false);Set(office,"DisplayAlerts",0);}else if(app=="Excel")Set(office,"DisplayAlerts",false);else Set(office,"DisplayAlerts",1);}
    int security=0;try{security=Convert.ToInt32(Get(office,"AutomationSecurity"));Set(office,"AutomationSecurity",3);}catch{if(shared)throw;}
    try{job(office);}finally{if(shared)try{Set(office,"AutomationSecurity",security);}catch{}}
   }catch(Exception e){failure=e;}
   finally{if(office!=null){if(!shared)try{if(app=="Word")Call(office,"Quit",false);else Call(office,"Quit");}catch{}try{Marshal.FinalReleaseComObject(office);}catch{}}GC.Collect();GC.WaitForPendingFinalizers();done.TrySetResult(true);}
  }){IsBackground=true};
  thread.SetApartmentState(ApartmentState.STA);thread.Start();
  var limit=Task.Delay(120000,cancel);while(!done.Task.IsCompleted&&!limit.IsCompleted){await Task.WhenAny(done.Task,limit,Task.Delay(250));if(app=="Word"&&!done.Task.IsCompleted)await Task.Run(()=>AcceptNotice(helpers));}
  bool finished=done.Task.IsCompleted;
  if(finished)for(int i=0;i<20&&Running(process).Intersect(started).Any();i++)await Task.Delay(100);
  // Only the copy started here is ever closed.
  Close(process,started);if(app=="Word")Close("PDFREFLOW",Running("PDFREFLOW").Except(helpers).ToArray());
  cancel.ThrowIfCancellationRequested();if(!finished)throw new TimeoutException(app+" took too long with this document.");
  if(failure!=null)throw new InvalidOperationException(app+" could not open this document. It may be protected or damaged.",failure);
  var file=new FileInfo(result);if(!file.Exists)throw new InvalidOperationException(app+" did not finish this document.");if(file.Length>80000000)throw new InvalidOperationException("The result is over 80 MB. Try fewer pages.");
  return File.ReadAllBytes(result);
 }
}
