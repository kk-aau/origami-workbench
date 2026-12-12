var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 1,
  "draft": {
    "id": "78d7b517-7659-4e71-a311-9f751779b1f5",
    "title": "折痕编辑入门",
    "steps": [
      {
        "workspaceId": "edit",
        "documentRef": "3c5e15ef-ce3c-4c73-8e4c-8f5537d80c44",
        "viewportId": "edit-line-tool",
        "id": "730f1dfd-c101-4332-9c48-f611523f0e9e",
        "name": "认识直线工具",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "867322ec-d04d-4caf-a351-7f9c1dd13d1d",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "使用绘制直线工具可以在纸面上添加山折、谷折或辅助线。下一步请亲自切换工具。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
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
        "workspaceId": "edit",
        "documentRef": "3c5e15ef-ce3c-4c73-8e4c-8f5537d80c44",
        "viewportId": "edit-line-tool",
        "id": "40b48033-9dbc-4a10-bdf8-7dd8171a3e19",
        "name": "切换到绘制直线",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "e00c50dd-969e-4f44-b5a9-7b199b662d4f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "9153ea1f-0ea5-4bfa-9443-d831fedd8ade"
            ],
            "config": {
              "outline": true,
              "color": "#007f82",
              "width": 2.5,
              "dash": false,
              "fill": false,
              "fillColor": "#00a69b",
              "fillOpacity": 0.2,
              "animation": "none",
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
            "id": "0812deda-12e6-43bb-a8bc-f3e677790473",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "9153ea1f-0ea5-4bfa-9443-d831fedd8ade"
            ],
            "config": {
              "gesture": "click",
              "duration": 1500,
              "hold": 200,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "fd23d9c3-29ce-4682-bc2e-806b5945c731",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点击高亮的绘制直线按钮。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e5ab1c9e-72ea-4aac-8afa-7dbe8a5b367f",
            "label": "工具切换检测",
            "enabled": true,
            "type": "core.toolState",
            "version": 1,
            "targetIds": [],
            "config": {
              "tool": "line",
              "errorText": "请选择指定工具"
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "e5ab1c9e-72ea-4aac-8afa-7dbe8a5b367f"
          }
        }
      },
      {
        "workspaceId": "edit",
        "documentRef": "3c5e15ef-ce3c-4c73-8e4c-8f5537d80c44",
        "viewportId": "edit-line-tool",
        "id": "5dce983c-20c0-4053-9646-76693604b1d1",
        "name": "画一条谷折线",
        "enabled": true,
        "practice": "read-only",
        "allowSkip": false,
        "modules": [
          {
            "id": "b6b691ee-99c3-4a94-bfbe-f2236dbd29fc",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "选择谷折。从纸张左上角连到右下角，确认线段位置和属性。可以撤销重画。",
              "layout": "bubble",
              "side": "right",
              "offset": 10,
              "maxWidth": 240,
              "fontSize": 14,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a1c3d7be-efac-4b3a-9f10-95b5444e98ac",
            "label": "新增折痕检测",
            "enabled": true,
            "type": "core.newCrease",
            "version": 1,
            "targetIds": [],
            "config": {
              "x1": 0,
              "y1": 0,
              "x2": 300,
              "y2": 300,
              "tolerance": 1.5,
              "assignment": "V",
              "errorText": "线的位置或线型不符，可撤销后再画"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "64156007-3c78-4c3f-86dd-203bb42e3667",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "核对两端和谷折线型，可撤销重画。",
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
            "moduleId": "a1c3d7be-efac-4b3a-9f10-95b5444e98ac"
          }
        }
      }
    ],
    "targets": [
      {
        "id": "9153ea1f-0ea5-4bfa-9443-d831fedd8ade",
        "kind": "ui",
        "workspaceId": "edit",
        "documentRef": "3c5e15ef-ce3c-4c73-8e4c-8f5537d80c44",
        "viewportId": "edit-line-tool",
        "phase": "main",
        "locator": {
          "anchor": "edit.tool.line",
          "windowId": "main"
        }
      }
    ],
    "names": {
      "9153ea1f-0ea5-4bfa-9443-d831fedd8ade": "绘制直线"
    },
    "workspaceDependencies": []
  }
}`;export{e as default};