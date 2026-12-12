var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "8e321c9d-87bc-4a1d-a812-cb63b692a53d",
    "title": "01 认识线型与线段工具",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "d44f709f-780c-419d-bff3-b5fa919375a5",
        "name": "看清当前线型",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "47a363e0-f9de-4514-80ae-e2a5d16a30e0",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "5016c77f-d05c-41a0-aeea-bccd93c2f8a1"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "8baa15cc-6502-4119-8376-ba2f64150c8f",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "5016c77f-d05c-41a0-aeea-bccd93c2f8a1"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0d37231e-a3b7-42ab-929c-5c9673ddecd5",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "看清当前线型",
              "body": "呼吸高亮跟随当前选中的线型。谷线表示谷折，峰线表示山折。先看清这一区域，再点播放栏的「确认并继续」。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "0862c6f5-55fe-43ba-a5fb-5c2bac4197d8",
        "name": "切换到峰线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "119d54e3-dd94-422a-a533-ead9a8110031",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "0a06ba17-4da6-417f-a135-040e30b21625"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e90335c9-9305-441b-bd6f-caad697fb2e0",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "0a06ba17-4da6-417f-a135-040e30b21625"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fde60f95-71c8-482e-a34c-a2d38ae127f2",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "切换到峰线",
              "body": "点击「峰线」。选中后的底色表示后续绘线使用山折类型。鼠标示范会循环，等你亲自点击后继续。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "86431532-fa14-4726-9bd1-d113b1413622",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "0a06ba17-4da6-417f-a135-040e30b21625"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的峰线按钮",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1aeea9cf-d904-4319-835b-5b5dc10db747",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "86431532-fa14-4726-9bd1-d113b1413622",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "86431532-fa14-4726-9bd1-d113b1413622"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "20403b3b-0cb4-406c-a17e-c955860c41d5",
        "name": "切回谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "17258e25-b573-4338-9958-687e1a5b63e0",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "ddee82fb-5d51-4ded-a083-e6667627407e"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3f86ce3b-f9c8-45d9-ad51-37ab6f625313",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "ddee82fb-5d51-4ded-a083-e6667627407e"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "07c8763c-3939-4966-9f8a-0eeb789bb368",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "切回谷线",
              "body": "点击「谷线」，为下一次谷折操作设置类型。注意选中底色会回到谷线。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "95b7c576-1019-4a92-a830-d840910227b0",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "ddee82fb-5d51-4ded-a083-e6667627407e"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击高亮的谷线按钮",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "2246d6f2-a673-470b-974d-870ec5149129",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "95b7c576-1019-4a92-a830-d840910227b0",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "95b7c576-1019-4a92-a830-d840910227b0"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "bd5f3a31-9b4a-4671-8e76-72dbe4e1c644",
        "name": "启用两点画线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "a2858b40-00aa-46c6-a7d5-644592c9bc6e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "12779009-ac65-4801-a20b-c5a89d4e1654"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "75427ee4-2f2e-4bc9-b15f-dfc0001aa5c1",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "12779009-ac65-4801-a20b-c5a89d4e1654"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "30ff01d8-943e-4feb-80a6-0b848c9262cb",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "启用两点画线",
              "body": "点击「线段」。接下来可以在纸面上先点起点，再点终点。本节只练习选择工具。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "663a6aa6-7d73-4854-93e2-0c2de3e554c7",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "12779009-ac65-4801-a20b-c5a89d4e1654"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点击指定目标",
              "successText": "目标已命中"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fd46765e-5ec3-42c2-945a-e07dc344205d",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "663a6aa6-7d73-4854-93e2-0c2de3e554c7",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 3500
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "663a6aa6-7d73-4854-93e2-0c2de3e554c7"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "id": "5ae9473b-32e0-4988-8c6e-3a034f7c367c",
        "name": "确认当前设置",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "00113553-3243-41cb-95b5-d21191e5a2e3",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "5016c77f-d05c-41a0-aeea-bccd93c2f8a1"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 3,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.52,
              "priority": 0,
              "padding": 0
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "50482db8-11e9-45d3-87fa-4d50724c5b80",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "5016c77f-d05c-41a0-aeea-bccd93c2f8a1"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 600,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "0a9e5d49-6643-44dd-a601-c028aa888ee7",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "确认当前设置",
              "body": "当前谷线已选中，线段工具已启用。高亮指向当前选中的类型。点「确认并继续」结束练习。",
              "layout": "subtitle",
              "side": "right",
              "offset": 10,
              "maxWidth": 530,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "5016c77f-d05c-41a0-aeea-bccd93c2f8a1",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.current",
          "role": "parameter"
        }
      },
      {
        "id": "0a06ba17-4da6-417f-a135-040e30b21625",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.mountain",
          "role": "control"
        }
      },
      {
        "id": "ddee82fb-5d51-4ded-a083-e6667627407e",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.valley",
          "role": "control"
        }
      },
      {
        "id": "12779009-ac65-4801-a20b-c5a89d4e1654",
        "kind": "ui",
        "workspaceId": "diagram",
        "documentRef": "cb5d7ce4-552a-4613-bcf7-9d82fe3c6dbd",
        "viewportId": "diagram-window",
        "phase": "main",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.tool.line",
          "role": "control"
        }
      }
    ],
    "names": {
      "5016c77f-d05c-41a0-aeea-bccd93c2f8a1": "当前选中的线型",
      "0a06ba17-4da6-417f-a135-040e30b21625": "峰线",
      "ddee82fb-5d51-4ded-a083-e6667627407e": "谷线",
      "12779009-ac65-4801-a20b-c5a89d4e1654": "线段工具"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};