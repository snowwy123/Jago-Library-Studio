// SPDX-License-Identifier: MIT
// Turns pages laid out by Library into a PDF with selectable text, using the browser engine already inside the app.
using System;using System.IO;using System.Threading;using System.Threading.Tasks;using System.Collections.Generic;using System.Drawing;using System.Windows.Forms;using System.Web.Script.Serialization;using Microsoft.Web.WebView2.Core;
internal static class PagePrinter {
 internal static async Task<byte[]> Print(CoreWebView2Environment environment,Form owner,string html,string work,CancellationToken cancel){
  Directory.CreateDirectory(work);string file=Path.Combine(work,"pages.html");File.WriteAllText(file,html,System.Text.Encoding.UTF8);
  var controller=await environment.CreateCoreWebView2ControllerAsync(owner.Handle);
  try{
   controller.IsVisible=false;controller.Bounds=new Rectangle(0,0,1000,1000);var core=controller.CoreWebView2;core.Settings.IsScriptEnabled=false;core.Settings.AreHostObjectsAllowed=false;core.Settings.IsWebMessageEnabled=false;
   // The pages carry their own pictures and fonts, so every other request is refused.
   string address=new Uri(file).AbsoluteUri;core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);core.WebResourceRequested+=(s,e)=>{string uri=e.Request.Uri;if(!uri.Equals(address,StringComparison.OrdinalIgnoreCase)&&!uri.StartsWith("data:",StringComparison.OrdinalIgnoreCase))e.Response=environment.CreateWebResourceResponse(null,403,"Blocked","");};
   var loaded=new TaskCompletionSource<bool>();core.NavigationCompleted+=(s,e)=>loaded.TrySetResult(e.IsSuccess);core.Navigate(address);
   if(await Task.WhenAny(loaded.Task,Task.Delay(60000,cancel))!=loaded.Task||!loaded.Task.Result){cancel.ThrowIfCancellationRequested();throw new InvalidOperationException("These pages could not be prepared.");}
   var print=core.CallDevToolsProtocolMethodAsync("Page.printToPDF","{\"printBackground\":true,\"preferCSSPageSize\":true,\"marginTop\":0,\"marginBottom\":0,\"marginLeft\":0,\"marginRight\":0}");
   if(await Task.WhenAny(print,Task.Delay(120000,cancel))!=print){cancel.ThrowIfCancellationRequested();throw new TimeoutException("Making this PDF took too long.");}
   var answer=new JavaScriptSerializer{MaxJsonLength=256000000}.Deserialize<Dictionary<string,object>>(await print);return Convert.FromBase64String(Convert.ToString(answer["data"]));
  }finally{controller.Close();}
 }
}
